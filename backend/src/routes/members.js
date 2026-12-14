const express = require('express');
const pool = require('../db/pool');
const statsService = require('../services/statsService');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const { gym_id, status } = req.query;
    if (gym_id && !statsService.isValidUuid(gym_id)) {
      return res.status(400).json({ error: 'Invalid gym_id format' });
    }
    if (status && !['active', 'inactive', 'frozen'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status filter' });
    }

    const conditions = [];
    const params = [];
    if (gym_id) {
      params.push(gym_id);
      conditions.push(`gym_id = $${params.length}`);
    }
    if (status) {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT id, gym_id, name, plan_type, member_type, status, joined_at, plan_expires_at, last_checkin_at
       FROM members
       ${where}
       ORDER BY created_at DESC
       LIMIT 100`,
      params
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.get('/churn', async (req, res, next) => {
  try {
    const { gym_id } = req.query;
    if (gym_id && !statsService.isValidUuid(gym_id)) {
      return res.status(400).json({ error: 'Invalid gym_id format' });
    }
    const params = [];
    let gymFilter = '';
    if (gym_id) {
      params.push(gym_id);
      gymFilter = 'AND m.gym_id = $1';
    }
    const { rows } = await pool.query(
      `SELECT
         m.id,
         m.gym_id,
         g.name AS gym_name,
         m.name,
         m.plan_type,
         m.last_checkin_at,
         FLOOR(EXTRACT(EPOCH FROM (NOW() - m.last_checkin_at)) / 86400)::int AS days_inactive
       FROM members m
       JOIN gyms g ON g.id = m.gym_id
       WHERE m.status = 'active'
         AND m.last_checkin_at < NOW() - INTERVAL '45 days'
         ${gymFilter}
       ORDER BY m.last_checkin_at ASC
       LIMIT 150`,
      params
    );
    res.json(
      rows.map((r) => ({
        ...r,
        risk_level: r.days_inactive >= 60 ? 'CRITICAL' : 'HIGH',
      }))
    );
  } catch (err) {
    next(err);
  }
});

module.exports = router;
