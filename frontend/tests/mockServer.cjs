const http = require('http');
const { WebSocketServer } = require('ws');

const GYMS = [
  { id: '11111111-1111-1111-1111-111111111101', name: 'WTF Gyms — Lajpat Nagar', city: 'New Delhi', capacity: 220, current_occupancy: 95, today_revenue: 18490, status: 'active' },
  { id: '11111111-1111-1111-1111-111111111102', name: 'WTF Gyms — Connaught Place', city: 'New Delhi', capacity: 180, current_occupancy: 80, today_revenue: 14990, status: 'active' },
  { id: '11111111-1111-1111-1111-111111111103', name: 'WTF Gyms — Bandra West', city: 'Mumbai', capacity: 300, current_occupancy: 276, today_revenue: 32000, status: 'active' },
  { id: '11111111-1111-1111-1111-111111111104', name: 'WTF Gyms — Powai', city: 'Mumbai', capacity: 250, current_occupancy: 120, today_revenue: 21000, status: 'active' },
  { id: '11111111-1111-1111-1111-111111111105', name: 'WTF Gyms — Indiranagar', city: 'Bengaluru', capacity: 200, current_occupancy: 90, today_revenue: 19500, status: 'active' },
  { id: '11111111-1111-1111-1111-111111111106', name: 'WTF Gyms — Koramangala', city: 'Bengaluru', capacity: 180, current_occupancy: 74, today_revenue: 16200, status: 'active' },
  { id: '11111111-1111-1111-1111-111111111107', name: 'WTF Gyms — Banjara Hills', city: 'Hyderabad', capacity: 160, current_occupancy: 62, today_revenue: 12500, status: 'active' },
  { id: '11111111-1111-1111-1111-111111111108', name: 'WTF Gyms — Sector 18 Noida', city: 'Noida', capacity: 140, current_occupancy: 48, today_revenue: 9800, status: 'active' },
  { id: '11111111-1111-1111-1111-111111111109', name: 'WTF Gyms — Salt Lake', city: 'Kolkata', capacity: 120, current_occupancy: 36, today_revenue: 1499, status: 'active' },
  { id: '11111111-1111-1111-1111-111111111110', name: 'WTF Gyms — Velachery', city: 'Chennai', capacity: 110, current_occupancy: 0, today_revenue: 4500, status: 'active' },
];

let anomalies = [
  {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
    gym_id: GYMS[2].id,
    gym_name: GYMS[2].name,
    type: 'capacity_breach',
    severity: 'critical',
    message: 'WTF Gyms — Bandra West occupancy at 276/300 (92%) — exceeds 90% capacity limit.',
    resolved: false,
    dismissed: false,
    detected_at: new Date().toISOString(),
    resolved_at: null,
  },
];

let simStatus = { status: 'paused', speed: 1 };

const server = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');

  if (req.url === '/api/gyms') {
    return res.end(JSON.stringify(GYMS));
  }
  if (req.url.startsWith('/api/analytics/feed')) {
    return res.end(
      JSON.stringify([
        {
          event_type: 'CHECKIN_EVENT',
          member_name: 'Rahul Sharma',
          gym_name: GYMS[0].name,
          gym_id: GYMS[0].id,
          timestamp: new Date().toISOString(),
        },
      ])
    );
  }
  if (req.url.startsWith('/api/anomalies')) {
    return res.end(JSON.stringify(anomalies));
  }
  if (req.url === '/api/simulator/status') {
    return res.end(JSON.stringify(simStatus));
  }
  if (req.url === '/api/simulator/start' && req.method === 'POST') {
    simStatus = { status: 'running', speed: 1 };
    broadcast({
      type: 'CHECKIN_EVENT',
      gym_id: GYMS[0].id,
      gym_name: GYMS[0].name,
      member_name: 'Ananya Iyer',
      timestamp: new Date().toISOString(),
      current_occupancy: GYMS[0].current_occupancy + 1,
      capacity_pct: 44,
    });
    return res.end(JSON.stringify(simStatus));
  }
  if (req.url === '/api/simulator/stop' && req.method === 'POST') {
    simStatus = { status: 'paused', speed: 1 };
    return res.end(JSON.stringify({ status: 'paused' }));
  }
  if (req.url === '/api/simulator/reset' && req.method === 'POST') {
    simStatus = { status: 'paused', speed: 1 };
    return res.end(JSON.stringify({ status: 'reset' }));
  }
  if (req.url === '/api/test/trigger-anomaly' && req.method === 'POST') {
    const newAnom = {
      type: 'ANOMALY_DETECTED',
      anomaly_id: `aaaaaaaa-aaaa-aaaa-aaaa-${Date.now().toString().slice(-12)}`,
      gym_id: GYMS[8].id,
      gym_name: GYMS[8].name,
      anomaly_type: 'revenue_drop',
      severity: 'warning',
      message: 'Salt Lake revenue dropped by 85% vs last week',
      detected_at: new Date().toISOString(),
    };
    broadcast(newAnom);
    return res.end(JSON.stringify({ ok: true }));
  }
  if (req.url.startsWith('/api/gyms/') && req.url.endsWith('/live')) {
    const gymId = req.url.split('/')[3];
    const g = GYMS.find((x) => x.id === gymId) || GYMS[0];
    return res.end(
      JSON.stringify({
        ...g,
        capacity_pct: Math.round((g.current_occupancy / g.capacity) * 100),
        active_anomalies: [],
        recent_events: [],
      })
    );
  }
  if (req.url.includes('/analytics')) {
    return res.end(
      JSON.stringify({
        peak_hours_heatmap: [{ day_of_week: 1, hour_of_day: 8, checkin_count: 64 }],
        revenue_by_plan: [
          { plan_type: 'monthly', revenue: 150000, count: 100 },
          { plan_type: 'quarterly', revenue: 120000, count: 30 },
          { plan_type: 'annual', revenue: 180000, count: 15 },
        ],
        churn_risk_members: [],
        new_vs_renewal: { new_count: 80, renewal_count: 20, new_pct: 80, renewal_pct: 20 },
      })
    );
  }
  if (req.url === '/api/analytics/cross-gym') {
    return res.end(
      JSON.stringify(
        GYMS.map((g, i) => ({ gym_id: g.id, gym_name: g.name, city: g.city, total_revenue: 300000 - i * 15000, rank: i + 1 }))
      )
    );
  }
  res.statusCode = 404;
  res.end(JSON.stringify({ error: 'Not found' }));
});

const wss = new WebSocketServer({ server, path: '/ws' });
function broadcast(payload) {
  const data = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === 1) client.send(data);
  });
}

const PORT = Number(process.env.MOCK_PORT) || 3001;
server.listen(PORT, () => {
  console.log(`[MockServer] Listening on ${PORT}`);
});

process.on('SIGTERM', () => process.exit(0));
process.on('SIGINT', () => process.exit(0));
