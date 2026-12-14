const pool = require('../db/pool');
const { runAnomalyCheckCycle } = require('../services/anomalyService');
const { broadcast } = require('../websocket/wsServer');

let detectorTimer = null;
let mvRefreshTimer = null;

function startAnomalyDetector(intervalMs = Number(process.env.ANOMALY_CHECK_INTERVAL_MS) || 30000) {
  stopAnomalyDetector();

  // Run immediately at startup so seeded anomaly scenarios appear within seconds
  runAnomalyCheckCycle(pool, broadcast).catch((err) => {
    console.error('[AnomalyDetector] Initial cycle failed:', err.message);
  });

  detectorTimer = setInterval(() => {
    runAnomalyCheckCycle(pool, broadcast).catch((err) => {
      console.error('[AnomalyDetector] Cycle failed:', err.message);
    });
  }, intervalMs);

  const mvIntervalMs = Number(process.env.MV_REFRESH_INTERVAL_MS) || 15 * 60 * 1000;
  mvRefreshTimer = setInterval(() => {
    pool
      .query('REFRESH MATERIALIZED VIEW CONCURRENTLY gym_hourly_stats')
      .catch((err) => {
        console.error('[MV Refresh] Failed:', err.message);
      });
  }, mvIntervalMs);

  return { detectorTimer, mvRefreshTimer };
}

function stopAnomalyDetector() {
  if (detectorTimer) {
    clearInterval(detectorTimer);
    detectorTimer = null;
  }
  if (mvRefreshTimer) {
    clearInterval(mvRefreshTimer);
    mvRefreshTimer = null;
  }
}

module.exports = {
  startAnomalyDetector,
  stopAnomalyDetector,
};
