const express = require('express');
const { simulatorService } = require('../services/simulatorService');

const router = express.Router();

router.get('/status', (req, res) => {
  res.json(simulatorService.getStatus());
});

router.post('/start', (req, res, next) => {
  try {
    const speed = req.body?.speed !== undefined ? Number(req.body.speed) : 1;
    if (![1, 5, 10].includes(speed)) {
      return res.status(400).json({ error: 'Invalid speed. Must be 1, 5, or 10' });
    }
    const result = simulatorService.start(speed);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/stop', (req, res) => {
  const result = simulatorService.stop();
  res.json({ status: result.status });
});

router.post('/reset', async (req, res, next) => {
  try {
    const result = await simulatorService.reset();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
