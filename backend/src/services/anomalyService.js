const pool = require('../db/pool');
const { getIstTodayStartUtc } = require('./statsService');

function getIstMinutesOfDay(date = new Date()) {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const ist = new Date(date.getTime() + istOffsetMs);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

function parseTimeStrToMinutes(timeStr) {
  if (!timeStr) return 0;
  const parts = String(timeStr).split(':').map(Number);
  return (parts[0] || 0) * 60 + (parts[1] || 0);
}

/**
 * Pure anomaly evaluation: Zero Check-ins (2+ hours during operating hours)
 */
function evaluateZeroCheckins({ gym, lastCheckinAt, now = new Date() }) {
  if (gym.status !== 'active') {
    return { triggered: false, shouldResolve: true };
  }

  const nowMin = getIstMinutesOfDay(now);
  const openMin = Math.max(parseTimeStrToMinutes(gym.opens_at || '06:00'), 6 * 60);
  const closeMin = Math.min(parseTimeStrToMinutes(gym.closes_at || '22:00'), 22 * 60);
  const withinOperatingHours = nowMin >= openMin && nowMin <= closeMin;

  const twoHoursMs = 2 * 60 * 60 * 1000;
  const lastCheckinMs = lastCheckinAt ? new Date(lastCheckinAt).getTime() : 0;
  const hasRecentCheckin = lastCheckinAt !== null && lastCheckinAt !== undefined && now.getTime() - lastCheckinMs < twoHoursMs;

  if (hasRecentCheckin) {
    return { triggered: false, shouldResolve: true };
  }

  if (withinOperatingHours) {
    return {
      triggered: true,
      shouldResolve: false,
      type: 'zero_checkins',
      severity: 'warning',
      message: `${gym.name} has recorded 0 check-ins in the last 2 hours during operating hours.`,
    };
  }

  return { triggered: false, shouldResolve: false };
}

/**
 * Pure anomaly evaluation: Capacity Breach (>90% trigger, <85% auto-resolve)
 */
function evaluateCapacityBreach({ gymName, currentOccupancy, capacity }) {
  if (!capacity || capacity <= 0) {
    return { triggered: false, shouldResolve: false };
  }
  const ratio = currentOccupancy / capacity;
  const pct = Math.round(ratio * 100);

  if (ratio > 0.90) {
    return {
      triggered: true,
      shouldResolve: false,
      type: 'capacity_breach',
      severity: 'critical',
      message: `${gymName} occupancy at ${currentOccupancy}/${capacity} (${pct}%) — exceeds 90% capacity limit.`,
    };
  }

  if (ratio < 0.85) {
    return { triggered: false, shouldResolve: true };
  }

  return { triggered: false, shouldResolve: false };
}

/**
 * Pure anomaly evaluation: Revenue Drop (>=30% below same day last week; resolves within 20%)
 */
function evaluateRevenueDrop({ gymName, todayRevenue, lastWeekRevenue }) {
  if (!lastWeekRevenue || lastWeekRevenue <= 0) {
    return { triggered: false, shouldResolve: true };
  }

  const ratio = todayRevenue / lastWeekRevenue;
  const dropPct = Math.round((1 - ratio) * 100);

  if (ratio <= 0.70) {
    return {
      triggered: true,
      shouldResolve: false,
      type: 'revenue_drop',
      severity: 'warning',
      message: `${gymName} today's revenue (₹${Math.round(todayRevenue).toLocaleString('en-IN')}) is ${dropPct}% below last week same day (₹${Math.round(lastWeekRevenue).toLocaleString('en-IN')}).`,
    };
  }

  if (ratio >= 0.80) {
    return { triggered: false, shouldResolve: true };
  }

  return { triggered: false, shouldResolve: false };
}

async function runAnomalyCheckCycle(db = pool, broadcastFn = () => {}) {
  const now = new Date();
  const todayStart = getIstTodayStartUtc(now);
  const msPerDay = 24 * 60 * 60 * 1000;
  const lastWeekStart = new Date(todayStart.getTime() - 7 * msPerDay);
  const lastWeekEnd = new Date(lastWeekStart.getTime() + msPerDay);
  const threeHoursAgo = new Date(now.getTime() - 3 * 60 * 60 * 1000);

  const [gymsRes, occRes, lastCiRes, revTodayRes, revLastWeekRes, activeAnomRes] = await Promise.all([
    db.query('SELECT id, name, capacity, status, opens_at, closes_at FROM gyms'),
    db.query('SELECT gym_id, COUNT(*)::int AS cnt FROM checkins WHERE checked_out IS NULL GROUP BY gym_id'),
    db.query(
      `SELECT gym_id, MAX(checked_in) AS last_ci
       FROM checkins
       WHERE checked_in >= $1
       GROUP BY gym_id`,
      [threeHoursAgo]
    ),
    db.query(
      `SELECT gym_id, COALESCE(SUM(amount), 0)::float8 AS total
       FROM payments
       WHERE paid_at >= $1
       GROUP BY gym_id`,
      [todayStart]
    ),
    db.query(
      `SELECT gym_id, COALESCE(SUM(amount), 0)::float8 AS total
       FROM payments
       WHERE paid_at >= $1 AND paid_at < $2
       GROUP BY gym_id`,
      [lastWeekStart, lastWeekEnd]
    ),
    db.query(
      `SELECT id, gym_id, type, severity, message, detected_at
       FROM anomalies
       WHERE resolved = FALSE`
    ),
  ]);

  const occMap = new Map(occRes.rows.map((r) => [r.gym_id, r.cnt]));
  const lastCiMap = new Map(lastCiRes.rows.map((r) => [r.gym_id, r.last_ci]));
  const todayRevMap = new Map(revTodayRes.rows.map((r) => [r.gym_id, r.total]));
  const lastWeekRevMap = new Map(revLastWeekRes.rows.map((r) => [r.gym_id, r.total]));
  const activeMap = new Map();
  for (const a of activeAnomRes.rows) {
    activeMap.set(`${a.gym_id}:${a.type}`, a);
  }

  const created = [];
  const resolved = [];

  for (const gym of gymsRes.rows) {
    const evaluations = [
      {
        type: 'zero_checkins',
        result: evaluateZeroCheckins({
          gym,
          lastCheckinAt: lastCiMap.get(gym.id) || null,
          now,
        }),
      },
      {
        type: 'capacity_breach',
        result: evaluateCapacityBreach({
          gymName: gym.name,
          currentOccupancy: occMap.get(gym.id) || 0,
          capacity: gym.capacity,
        }),
      },
      {
        type: 'revenue_drop',
        result: evaluateRevenueDrop({
          gymName: gym.name,
          todayRevenue: todayRevMap.get(gym.id) || 0,
          lastWeekRevenue: lastWeekRevMap.get(gym.id) || 0,
        }),
      },
    ];

    for (const { type, result } of evaluations) {
      const existing = activeMap.get(`${gym.id}:${type}`);

      if (result.triggered && !existing) {
        const ins = await db.query(
          `INSERT INTO anomalies (gym_id, type, severity, message)
           VALUES ($1, $2, $3, $4)
           RETURNING id, gym_id, type, severity, message, resolved, dismissed, detected_at, resolved_at`,
          [gym.id, result.type, result.severity, result.message]
        );
        const anomaly = ins.rows[0];
        created.push(anomaly);
        broadcastFn({
          type: 'ANOMALY_DETECTED',
          anomaly_id: anomaly.id,
          gym_id: gym.id,
          gym_name: gym.name,
          anomaly_type: anomaly.type,
          severity: anomaly.severity,
          message: anomaly.message,
          detected_at: anomaly.detected_at,
        });
      } else if (result.shouldResolve && existing) {
        const upd = await db.query(
          `UPDATE anomalies
           SET resolved = TRUE, resolved_at = NOW()
           WHERE id = $1
           RETURNING id, gym_id, resolved_at`,
          [existing.id]
        );
        const row = upd.rows[0];
        resolved.push(row);
        broadcastFn({
          type: 'ANOMALY_RESOLVED',
          anomaly_id: row.id,
          gym_id: row.gym_id,
          resolved_at: row.resolved_at,
        });
      }
    }
  }

  return { created, resolved };
}

async function listAnomalies({ gymId, severity, includeResolved = false } = {}, db = pool) {
  const conditions = [];
  const params = [];

  if (includeResolved) {
    conditions.push(`(a.resolved = FALSE OR a.resolved_at >= NOW() - INTERVAL '24 hours')`);
  } else {
    conditions.push(`a.resolved = FALSE`);
  }

  if (gymId) {
    params.push(gymId);
    conditions.push(`a.gym_id = $${params.length}`);
  }

  if (severity) {
    params.push(severity);
    conditions.push(`a.severity = $${params.length}`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT
       a.id,
       a.gym_id,
       g.name AS gym_name,
       a.type,
       a.severity,
       a.message,
       a.resolved,
       a.dismissed,
       a.detected_at,
       a.resolved_at
     FROM anomalies a
     JOIN gyms g ON g.id = a.gym_id
     ${whereClause}
     ORDER BY a.detected_at DESC`,
    params
  );

  return rows;
}

async function dismissAnomaly(id, db = pool) {
  const existing = await db.query(
    `SELECT id, gym_id, type, severity, message, resolved, dismissed, detected_at, resolved_at
     FROM anomalies
     WHERE id = $1`,
    [id]
  );

  if (existing.rows.length === 0) {
    const err = new Error('Anomaly not found');
    err.status = 404;
    throw err;
  }

  const record = existing.rows[0];
  if (record.severity === 'critical') {
    const err = new Error('Critical anomalies cannot be dismissed');
    err.status = 403;
    throw err;
  }

  const { rows } = await db.query(
    `UPDATE anomalies
     SET dismissed = TRUE
     WHERE id = $1
     RETURNING id, gym_id, type, severity, message, resolved, dismissed, detected_at, resolved_at`,
    [id]
  );

  return rows[0];
}

module.exports = {
  getIstMinutesOfDay,
  evaluateZeroCheckins,
  evaluateCapacityBreach,
  evaluateRevenueDrop,
  runAnomalyCheckCycle,
  listAnomalies,
  dismissAnomaly,
};
