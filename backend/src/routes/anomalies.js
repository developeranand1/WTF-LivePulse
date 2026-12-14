const express = require('express');
const anomalyService = require('../services/anomalyService');
const statsService = require('../services/statsService');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const { gym_id, severity, include_resolved } = req.query;

    if (gym_id && !statsService.isValidUuid(gym_id)) {
      return res.status(400).json({ error: 'Invalid gym_id format' });
    }
    if (severity && !['warning', 'critical'].includes(severity)) {
      return res.status(400).json({ error: 'Invalid severity. Must be warning or critical' });
    }

    const anomalies = await anomalyService.listAnomalies({
      gymId: gym_id || null,
      severity: severity || null,
      includeResolved: include_resolved === 'true',
    });
    res.json(anomalies);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/dismiss', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!statsService.isValidUuid(id)) {
      return res.status(400).json({ error: 'Invalid anomaly id format' });
    }
    const updated = await anomalyService.dismissAnomaly(id);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
