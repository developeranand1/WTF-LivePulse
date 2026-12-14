const express = require('express');
const statsService = require('../services/statsService');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const gyms = await statsService.getAllGyms();
    res.json(gyms);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/live', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!statsService.isValidUuid(id)) {
      return res.status(400).json({ error: 'Invalid gym id format' });
    }
    const snapshot = await statsService.getGymLiveSnapshot(id);
    if (!snapshot) {
      return res.status(404).json({ error: 'Gym not found' });
    }
    res.json(snapshot);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/analytics', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { dateRange = '30d' } = req.query;
    if (!statsService.isValidUuid(id)) {
      return res.status(400).json({ error: 'Invalid gym id format' });
    }
    if (!['7d', '30d', '90d'].includes(dateRange)) {
      return res.status(400).json({ error: 'Invalid dateRange. Must be 7d, 30d, or 90d' });
    }
    const analytics = await statsService.getGymAnalytics(id, dateRange);
    if (!analytics) {
      return res.status(404).json({ error: 'Gym not found' });
    }
    res.json(analytics);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
