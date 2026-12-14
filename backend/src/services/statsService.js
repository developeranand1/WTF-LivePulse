const pool = require('../db/pool');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUuid(id) {
  return typeof id === 'string' && UUID_REGEX.test(id);
}

function getIstTodayStartUtc(now = new Date()) {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffsetMs);
  const istMidnight = Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate(),
    0, 0, 0, 0
  );
  return new Date(istMidnight - istOffsetMs);
}

async function getAllGyms(db = pool) {
  const todayStart = getIstTodayStartUtc();
  const { rows } = await db.query(
    `SELECT
       g.id,
       g.name,
       g.city,
       g.address,
       g.capacity,
       g.status,
       g.opens_at,
       g.closes_at,
       COALESCE(occ.cnt, 0)::int AS current_occupancy,
       COALESCE(rev.total, 0)::float8 AS today_revenue,
       COALESCE(anom.cnt, 0)::int AS active_anomalies
     FROM gyms g
     LEFT JOIN (
       SELECT gym_id, COUNT(*)::int AS cnt
       FROM checkins
       WHERE checked_out IS NULL
       GROUP BY gym_id
     ) occ ON occ.gym_id = g.id
     LEFT JOIN (
       SELECT gym_id, SUM(amount) AS total
       FROM payments
       WHERE paid_at >= $1
       GROUP BY gym_id
     ) rev ON rev.gym_id = g.id
     LEFT JOIN (
       SELECT gym_id, COUNT(*)::int AS cnt
       FROM anomalies
       WHERE resolved = FALSE
       GROUP BY gym_id
     ) anom ON anom.gym_id = g.id
     ORDER BY g.capacity DESC, g.name ASC`,
    [todayStart]
  );
  return rows;
}

async function getGymLiveSnapshot(gymId, db = pool) {
  const todayStart = getIstTodayStartUtc();
  const recentWindow = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [gymRes, occRes, revRes, anomRes, eventsRes] = await Promise.all([
    db.query(
      'SELECT id, name, city, address, capacity, status, opens_at, closes_at FROM gyms WHERE id = $1',
      [gymId]
    ),
    db.query(
      'SELECT COUNT(*)::int AS current_occupancy FROM checkins WHERE gym_id = $1 AND checked_out IS NULL',
      [gymId]
    ),
    db.query(
      'SELECT COALESCE(SUM(amount), 0)::float8 AS today_revenue FROM payments WHERE gym_id = $1 AND paid_at >= $2',
      [gymId, todayStart]
    ),
    db.query(
      `SELECT id, gym_id, type, severity, message, resolved, dismissed, detected_at, resolved_at
       FROM anomalies
       WHERE gym_id = $1 AND resolved = FALSE
       ORDER BY detected_at DESC`,
      [gymId]
    ),
    db.query(
      `SELECT * FROM (
         (
           SELECT
             CASE WHEN c.checked_out IS NOT NULL THEN 'CHECKOUT_EVENT' ELSE 'CHECKIN_EVENT' END AS event_type,
             m.name AS member_name,
             g.name AS gym_name,
             c.gym_id,
             COALESCE(c.checked_out, c.checked_in) AS event_time,
             NULL::float8 AS amount,
             NULL::text AS plan_type
           FROM checkins c
           JOIN members m ON m.id = c.member_id
           JOIN gyms g ON g.id = c.gym_id
           WHERE c.gym_id = $1 AND c.checked_in >= $2
           ORDER BY COALESCE(c.checked_out, c.checked_in) DESC
           LIMIT 15
         )
         UNION ALL
         (
           SELECT
             'PAYMENT_EVENT' AS event_type,
             m.name AS member_name,
             g.name AS gym_name,
             p.gym_id,
             p.paid_at AS event_time,
             p.amount::float8 AS amount,
             p.plan_type
           FROM payments p
           JOIN members m ON m.id = p.member_id
           JOIN gyms g ON g.id = p.gym_id
           WHERE p.gym_id = $1 AND p.paid_at >= $2
           ORDER BY p.paid_at DESC
           LIMIT 10
         )
       ) combined
       ORDER BY event_time DESC
       LIMIT 20`,
      [gymId, recentWindow]
    ),
  ]);

  if (gymRes.rows.length === 0) return null;

  const gym = gymRes.rows[0];
  const currentOccupancy = occRes.rows[0].current_occupancy;

  return {
    ...gym,
    current_occupancy: currentOccupancy,
    capacity_pct: Math.round((currentOccupancy / gym.capacity) * 100),
    today_revenue: revRes.rows[0].today_revenue,
    active_anomalies: anomRes.rows,
    recent_events: eventsRes.rows,
  };
}

async function getRecentActivityFeed(limit = 20, db = pool) {
  const recentWindow = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const { rows } = await db.query(
    `SELECT * FROM (
       (
         SELECT
           CASE WHEN c.checked_out IS NOT NULL THEN 'CHECKOUT_EVENT' ELSE 'CHECKIN_EVENT' END AS event_type,
           m.name AS member_name,
           g.name AS gym_name,
           c.gym_id,
           COALESCE(c.checked_out, c.checked_in) AS timestamp,
           NULL::float8 AS amount,
           NULL::text AS plan_type
         FROM checkins c
         JOIN members m ON m.id = c.member_id
         JOIN gyms g ON g.id = c.gym_id
         WHERE c.checked_in >= $1
         ORDER BY COALESCE(c.checked_out, c.checked_in) DESC
         LIMIT $2
       )
       UNION ALL
       (
         SELECT
           'PAYMENT_EVENT' AS event_type,
           m.name AS member_name,
           g.name AS gym_name,
           p.gym_id,
           p.paid_at AS timestamp,
           p.amount::float8 AS amount,
           p.plan_type
         FROM payments p
         JOIN members m ON m.id = p.member_id
         JOIN gyms g ON g.id = p.gym_id
         WHERE p.paid_at >= $1
         ORDER BY p.paid_at DESC
         LIMIT $2
       )
     ) feed
     ORDER BY timestamp DESC
     LIMIT $2`,
    [recentWindow, limit]
  );
  return rows;
}

const VALID_RANGES = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
};

async function getGymAnalytics(gymId, dateRange = '30d', db = pool) {
  const days = VALID_RANGES[dateRange];
  if (!days) {
    const err = new Error('Invalid dateRange. Expected 7d, 30d, or 90d.');
    err.status = 400;
    throw err;
  }

  const gymRes = await db.query('SELECT id, name, capacity FROM gyms WHERE id = $1', [gymId]);
  if (gymRes.rows.length === 0) return null;

  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const [heatmapRes, planRevRes, churnRes, ratioRes] = await Promise.all([
    db.query(
      `SELECT day_of_week, hour_of_day, checkin_count
       FROM gym_hourly_stats
       WHERE gym_id = $1
       ORDER BY day_of_week, hour_of_day`,
      [gymId]
    ),
    db.query(
      `SELECT plan_type, COALESCE(SUM(amount), 0)::float8 AS revenue, COUNT(*)::int AS count
       FROM payments
       WHERE gym_id = $1 AND paid_at >= $2
       GROUP BY plan_type`,
      [gymId, since]
    ),
    db.query(
      `SELECT
         id,
         name,
         plan_type,
         last_checkin_at,
         FLOOR(EXTRACT(EPOCH FROM (NOW() - last_checkin_at)) / 86400)::int AS days_inactive
       FROM members
       WHERE gym_id = $1
         AND status = 'active'
         AND last_checkin_at < NOW() - INTERVAL '45 days'
       ORDER BY last_checkin_at ASC
       LIMIT 100`,
      [gymId]
    ),
    db.query(
      `SELECT payment_type, COUNT(*)::int AS count, COALESCE(SUM(amount), 0)::float8 AS revenue
       FROM payments
       WHERE gym_id = $1 AND paid_at >= $2
       GROUP BY payment_type`,
      [gymId, since]
    ),
  ]);

  const planTypes = ['monthly', 'quarterly', 'annual'];
  const planMap = new Map(planRevRes.rows.map((r) => [r.plan_type, r]));
  const revenueByPlan = planTypes.map((pt) => ({
    plan_type: pt,
    revenue: planMap.get(pt)?.revenue || 0,
    count: planMap.get(pt)?.count || 0,
  }));

  const churnMembers = churnRes.rows.map((m) => ({
    ...m,
    risk_level: m.days_inactive >= 60 ? 'CRITICAL' : 'HIGH',
  }));

  const ratioMap = new Map(ratioRes.rows.map((r) => [r.payment_type, r]));
  const newCount = ratioMap.get('new')?.count || 0;
  const renewalCount = ratioMap.get('renewal')?.count || 0;
  const totalSales = newCount + renewalCount;

  return {
    gym_id: gymId,
    gym_name: gymRes.rows[0].name,
    date_range: dateRange,
    peak_hours_heatmap: heatmapRes.rows,
    revenue_by_plan: revenueByPlan,
    churn_risk_members: churnMembers,
    new_vs_renewal: {
      new_count: newCount,
      renewal_count: renewalCount,
      new_pct: totalSales > 0 ? Math.round((newCount / totalSales) * 100) : 0,
      renewal_pct: totalSales > 0 ? Math.round((renewalCount / totalSales) * 100) : 0,
    },
  };
}

async function getCrossGymRevenue(db = pool) {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const { rows } = await db.query(
    `SELECT
       g.id AS gym_id,
       g.name AS gym_name,
       g.city,
       COALESCE(p.total_revenue, 0)::float8 AS total_revenue
     FROM gyms g
     LEFT JOIN (
       SELECT gym_id, SUM(amount) AS total_revenue
       FROM payments
       WHERE paid_at >= $1
       GROUP BY gym_id
     ) p ON p.gym_id = g.id
     ORDER BY total_revenue DESC, g.name ASC`,
    [since]
  );

  return rows.map((row, idx) => ({
    ...row,
    rank: idx + 1,
  }));
}

module.exports = {
  isValidUuid,
  getIstTodayStartUtc,
  getAllGyms,
  getGymLiveSnapshot,
  getRecentActivityFeed,
  getGymAnalytics,
  getCrossGymRevenue,
};
