require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');

const pool = require('./db/pool');
const { seedDatabase } = require('./db/seeds/seed');
const { initWebSocket } = require('./websocket/wsServer');
const { startAnomalyDetector, stopAnomalyDetector } = require('./jobs/anomalyDetector');
const { initSimulator } = require('./jobs/simulator');

const gymsRoutes = require('./routes/gyms');
const membersRoutes = require('./routes/members');
const analyticsRoutes = require('./routes/analytics');
const anomaliesRoutes = require('./routes/anomalies');
const simulatorRoutes = require('./routes/simulator');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ status: 'error', error: err.message });
  }
});

app.use('/api/gyms', gymsRoutes);
app.use('/api/members', membersRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/anomalies', anomaliesRoutes);
app.use('/api/simulator', simulatorRoutes);

app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) {
    console.error('[API Error]', err);
  }
  res.status(status).json({ error: err.message || 'Internal Server Error' });
});

async function startServer() {
  const port = Number(process.env.PORT) || 3001;
  const server = http.createServer(app);
  initWebSocket(server);
  initSimulator();

  await seedDatabase(pool);
  startAnomalyDetector();

  server.listen(port, () => {
    console.log(`[WTF LivePulse] Backend running on port ${port}`);
  });

  const shutdown = () => {
    stopAnomalyDetector();
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  return server;
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[Startup Error]', err);
    process.exit(1);
  });
}

module.exports = { app, startServer };
