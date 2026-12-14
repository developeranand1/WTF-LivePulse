const express = require('express');
const statsService = require('../services/statsService');

const router = express.Router();

router.get('/cross-gym', async (req, res, next) => {
  try {
    const rankings = await statsService.getCrossGymRevenue();
    res.json(rankings);
  } catch (err) {
    next(err);
  }
});

router.get('/feed', async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const feed = await statsService.getRecentActivityFeed(limit);
    res.json(feed);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
