const pool = require('../db/pool');
const { getIstTodayStartUtc } = require('./statsService');

const PLAN_PRICES = {
  monthly: 1499,
  quarterly: 3999,
  annual: 11999,
};

// Hourly traffic probability weights (IST) matching Section 4.1
const HOURLY_TRAFFIC_WEIGHTS = {
  0: 0.02, 1: 0.01, 2: 0.01, 3: 0.01, 4: 0.02,
  5: 0.40, 6: 0.60,
  7: 1.00, 8: 1.00, 9: 1.00,
  10: 0.40, 11: 0.40,
  12: 0.30, 13: 0.30,
  14: 0.20, 15: 0.20, 16: 0.20,
  17: 0.90, 18: 0.90, 19: 0.90, 20: 0.90,
  21: 0.35, 22: 0.20,
  23: 0.02,
};

function getHourlyTrafficWeight(hour) {
  const normalized = ((Math.floor(hour) % 24) + 24) % 24;
  return HOURLY_TRAFFIC_WEIGHTS[normalized] ?? 0.2;
}

function getIstHour(date = new Date()) {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const ist = new Date(date.getTime() + istOffsetMs);
  return ist.getUTCHours();
}

function generateSimulatedEventType(hour, openSessionsCount, randomFn = Math.random) {
  const weight = getHourlyTrafficWeight(hour);
  const r = randomFn();
  if (openSessionsCount > 0 && r < 0.38) {
    return 'CHECKOUT';
  }
  if (r < 0.38 + 0.14 * Math.max(0.3, weight)) {
    return 'PAYMENT';
  }
  return 'CHECKIN';
}

class SimulatorService {
  constructor() {
    this.running = false;
    this.speed = 1;
    this.timer = null;
    this.broadcastFn = () => {};
    this.db = pool;
  }

  configure({ broadcastFn, db }) {
    if (broadcastFn) this.broadcastFn = broadcastFn;
    if (db) this.db = db;
  }

  getStatus() {
    return {
      status: this.running ? 'running' : 'paused',
      speed: this.speed,
    };
  }

  start(speed = 1) {
    const validSpeed = Number(speed);
    if (![1, 5, 10].includes(validSpeed)) {
      const err = new Error('Speed must be 1, 5, or 10');
      err.status = 400;
      throw err;
    }

    this.stop();
    this.speed = validSpeed;
    this.running = true;

    const intervalMs = Math.max(200, Math.floor(2000 / this.speed));
    this.timer = setInterval(() => {
      this.tick().catch((err) => {
        console.error('[Simulator] Tick error:', err.message);
      });
    }, intervalMs);

    return { status: 'running', speed: this.speed };
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.running = false;
    return { status: 'paused', speed: this.speed };
  }

  async reset() {
    this.stop();
    await this.db.query(
      'UPDATE checkins SET checked_out = NOW() WHERE checked_out IS NULL'
    );
    return { status: 'reset' };
  }

  async tick() {
    const istHour = getIstHour(new Date());
    const openCountRes = await this.db.query(
      'SELECT COUNT(*)::int AS cnt FROM checkins WHERE checked_out IS NULL'
    );
    const openCount = openCountRes.rows[0].cnt;
    const action = generateSimulatedEventType(istHour, openCount);

    if (action === 'CHECKOUT') {
      return this.simulateCheckout();
    }
    if (action === 'PAYMENT') {
      return this.simulatePayment();
    }
    return this.simulateCheckin();
  }

  async simulateCheckin() {
    // Pick an active member from a random active gym (preferring non-Velachery occasionally or any active gym)
    const gymRes = await this.db.query(
      `SELECT id, name, capacity
       FROM gyms
       WHERE status = 'active'
       ORDER BY RANDOM()
       LIMIT 1`
    );
    if (gymRes.rows.length === 0) return null;
    const gym = gymRes.rows[0];

    const memberRes = await this.db.query(
      `SELECT id, name
       FROM members
       WHERE gym_id = $1 AND status = 'active'
       ORDER BY RANDOM()
       LIMIT 1`,
      [gym.id]
    );
    if (memberRes.rows.length === 0) return null;
    const member = memberRes.rows[0];

    const now = new Date();
    await this.db.query(
      'INSERT INTO checkins (member_id, gym_id, checked_in) VALUES ($1, $2, $3)',
      [member.id, gym.id, now]
    );
    await this.db.query(
      'UPDATE members SET last_checkin_at = $1 WHERE id = $2',
      [now, member.id]
    );

    const occRes = await this.db.query(
      'SELECT COUNT(*)::int AS cnt FROM checkins WHERE gym_id = $1 AND checked_out IS NULL',
      [gym.id]
    );
    const currentOccupancy = occRes.rows[0].cnt;
    const capacityPct = Math.round((currentOccupancy / gym.capacity) * 100);

    const event = {
      type: 'CHECKIN_EVENT',
      gym_id: gym.id,
      gym_name: gym.name,
      member_name: member.name,
      timestamp: now.toISOString(),
      current_occupancy: currentOccupancy,
      capacity_pct: capacityPct,
    };
    this.broadcastFn(event);
    return event;
  }

  async simulateCheckout() {
    const openRes = await this.db.query(
      `SELECT c.id, c.gym_id, m.name AS member_name, g.name AS gym_name, g.capacity
       FROM checkins c
       JOIN members m ON m.id = c.member_id
       JOIN gyms g ON g.id = c.gym_id
       WHERE c.checked_out IS NULL
       ORDER BY c.checked_in ASC
       LIMIT 1`
    );
    if (openRes.rows.length === 0) {
      return this.simulateCheckin();
    }

    const row = openRes.rows[0];
    const now = new Date();
    await this.db.query('UPDATE checkins SET checked_out = $1 WHERE id = $2', [now, row.id]);

    const occRes = await this.db.query(
      'SELECT COUNT(*)::int AS cnt FROM checkins WHERE gym_id = $1 AND checked_out IS NULL',
      [row.gym_id]
    );
    const currentOccupancy = occRes.rows[0].cnt;
    const capacityPct = Math.round((currentOccupancy / row.capacity) * 100);

    const event = {
      type: 'CHECKOUT_EVENT',
      gym_id: row.gym_id,
      gym_name: row.gym_name,
      member_name: row.member_name,
      timestamp: now.toISOString(),
      current_occupancy: currentOccupancy,
      capacity_pct: capacityPct,
    };
    this.broadcastFn(event);
    return event;
  }

  async simulatePayment() {
    const memberRes = await this.db.query(
      `SELECT m.id, m.name, m.gym_id, m.plan_type, g.name AS gym_name
       FROM members m
       JOIN gyms g ON g.id = m.gym_id
       WHERE m.status = 'active'
       ORDER BY RANDOM()
       LIMIT 1`
    );
    if (memberRes.rows.length === 0) return null;
    const member = memberRes.rows[0];
    const amount = PLAN_PRICES[member.plan_type] || 1499;
    const now = new Date();

    await this.db.query(
      `INSERT INTO payments (member_id, gym_id, amount, plan_type, payment_type, paid_at)
       VALUES ($1, $2, $3, $4, 'renewal', $5)`,
      [member.id, member.gym_id, amount, member.plan_type, now]
    );

    const todayStart = getIstTodayStartUtc(now);
    const revRes = await this.db.query(
      'SELECT COALESCE(SUM(amount), 0)::float8 AS total FROM payments WHERE gym_id = $1 AND paid_at >= $2',
      [member.gym_id, todayStart]
    );

    const event = {
      type: 'PAYMENT_EVENT',
      gym_id: member.gym_id,
      gym_name: member.gym_name,
      amount,
      plan_type: member.plan_type,
      member_name: member.name,
      today_total: revRes.rows[0].total,
      timestamp: now.toISOString(),
    };
    this.broadcastFn(event);
    return event;
  }
}

const simulatorService = new SimulatorService();

module.exports = {
  SimulatorService,
  simulatorService,
  getHourlyTrafficWeight,
  generateSimulatedEventType,
  HOURLY_TRAFFIC_WEIGHTS,
};
