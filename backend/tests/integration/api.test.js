const request = require('supertest');
const http = require('http');
const { WebSocket } = require('ws');

const GYM_IDS = [
  '11111111-1111-1111-1111-111111111101',
  '11111111-1111-1111-1111-111111111102',
  '11111111-1111-1111-1111-111111111103',
  '11111111-1111-1111-1111-111111111104',
  '11111111-1111-1111-1111-111111111105',
  '11111111-1111-1111-1111-111111111106',
  '11111111-1111-1111-1111-111111111107',
  '11111111-1111-1111-1111-111111111108',
  '11111111-1111-1111-1111-111111111109',
  '11111111-1111-1111-1111-111111111110',
];

const MOCK_GYMS = GYM_IDS.map((id, idx) => ({
  id,
  name: `WTF Gyms — Location ${idx + 1}`,
  city: idx < 2 ? 'New Delhi' : 'Mumbai',
  address: 'Main Street',
  capacity: 200 - idx * 10,
  status: 'active',
  opens_at: '06:00:00',
  closes_at: '22:00:00',
  current_occupancy: idx === 2 ? 190 : 20 + idx,
  today_revenue: 15000 + idx * 1000,
  active_anomalies: 0,
}));

const CRITICAL_ANOMALY_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
const WARNING_ANOMALY_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2';
const MISSING_UUID = '99999999-9999-9999-9999-999999999999';

let mockAnomaliesState = [];

jest.mock('../../src/db/pool', () => ({
  query: jest.fn(async (sql, params = []) => {
    if (sql.trim() === 'SELECT 1') return { rows: [{ '?column?': 1 }] };

    if (sql.includes('FROM gyms g') && sql.includes('LEFT JOIN')) {
      if (sql.includes('total_revenue DESC')) {
        return {
          rows: MOCK_GYMS.map((g, i) => ({
            gym_id: g.id,
            gym_name: g.name,
            city: g.city,
            total_revenue: 400000 - i * 25000,
          })),
        };
      }
      return { rows: MOCK_GYMS };
    }

    if (sql.includes('FROM gyms WHERE id = $1')) {
      const gym = MOCK_GYMS.find((g) => g.id === params[0]);
      return { rows: gym ? [gym] : [] };
    }

    if (sql.includes('AS current_occupancy FROM checkins')) {
      return { rows: [{ current_occupancy: 42 }] };
    }

    if (sql.includes('AS today_revenue FROM payments')) {
      return { rows: [{ today_revenue: 24500 }] };
    }

    if (sql.includes('FROM anomalies') && sql.includes('WHERE gym_id = $1 AND resolved = FALSE')) {
      return { rows: [] };
    }

    if (sql.includes('FROM checkins c') && sql.includes('UNION ALL')) {
      return {
        rows: [
          {
            event_type: 'CHECKIN_EVENT',
            member_name: 'Rahul Sharma',
            gym_name: MOCK_GYMS[0].name,
            gym_id: MOCK_GYMS[0].id,
            event_time: new Date().toISOString(),
            timestamp: new Date().toISOString(),
            amount: null,
            plan_type: null,
          },
        ],
      };
    }

    if (sql.includes('FROM gym_hourly_stats')) {
      return { rows: [{ day_of_week: 1, hour_of_day: 8, checkin_count: 55 }] };
    }

    if (sql.includes('GROUP BY plan_type')) {
      return {
        rows: [
          { plan_type: 'monthly', revenue: 149900, count: 100 },
          { plan_type: 'quarterly', revenue: 119970, count: 30 },
          { plan_type: 'annual', revenue: 119990, count: 10 },
        ],
      };
    }

    if (sql.includes('last_checkin_at < NOW()')) {
      return {
        rows: [
          {
            id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
            gym_id: MOCK_GYMS[0].id,
            gym_name: MOCK_GYMS[0].name,
            name: 'Ankit Verma',
            plan_type: 'monthly',
            last_checkin_at: new Date(Date.now() - 50 * 86400000).toISOString(),
            days_inactive: 50,
          },
        ],
      };
    }

    if (sql.includes('GROUP BY payment_type')) {
      return {
        rows: [
          { payment_type: 'new', count: 80, revenue: 200000 },
          { payment_type: 'renewal', count: 20, revenue: 50000 },
        ],
      };
    }

    if (sql.includes('FROM anomalies a')) {
      return { rows: mockAnomaliesState };
    }

    if (sql.includes('FROM anomalies') && sql.includes('WHERE id = $1')) {
      const found = mockAnomaliesState.find((a) => a.id === params[0]);
      return { rows: found ? [found] : [] };
    }

    if (sql.includes('UPDATE anomalies') && sql.includes('SET dismissed = TRUE')) {
      const idx = mockAnomaliesState.findIndex((a) => a.id === params[0]);
      if (idx >= 0) {
        mockAnomaliesState[idx] = { ...mockAnomaliesState[idx], dismissed: true };
        return { rows: [mockAnomaliesState[idx]] };
      }
      return { rows: [] };
    }

    if (sql.includes('FROM members')) {
      return { rows: [] };
    }

    if (sql.includes('UPDATE checkins SET checked_out = NOW()')) {
      return { rows: [] };
    }

    return { rows: [] };
  }),
  on: jest.fn(),
  connect: jest.fn(),
}));

const { app } = require('../../src/app');
const { simulatorService } = require('../../src/services/simulatorService');
const { initWebSocket, broadcast, getClientCount, closeWebSocket } = require('../../src/websocket/wsServer');

describe('Backend REST & WebSocket Integration Tests', () => {
  beforeEach(() => {
    mockAnomaliesState = [];
    simulatorService.stop();
  });

  afterAll(() => {
    simulatorService.stop();
    closeWebSocket();
  });

  test('1. GET /api/health returns ok status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test('2. GET /api/gyms returns 10 seeded gyms with occupancy and today_revenue', async () => {
    const res = await request(app).get('/api/gyms');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(10);
    expect(res.body[0]).toHaveProperty('id');
    expect(res.body[0]).toHaveProperty('name');
    expect(res.body[0]).toHaveProperty('capacity');
    expect(res.body[0]).toHaveProperty('current_occupancy');
    expect(res.body[0]).toHaveProperty('today_revenue');
  });

  test('3. GET /api/gyms/:id/live returns all required live snapshot fields', async () => {
    const res = await request(app).get(`/api/gyms/${GYM_IDS[0]}/live`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: GYM_IDS[0],
      current_occupancy: 42,
      today_revenue: 24500,
    });
    expect(Array.isArray(res.body.active_anomalies)).toBe(true);
    expect(Array.isArray(res.body.recent_events)).toBe(true);
  });

  test('4. GET /api/gyms/:id/live returns 400 on invalid UUID and 404 on missing gym', async () => {
    const badRes = await request(app).get('/api/gyms/not-a-uuid/live');
    expect(badRes.status).toBe(400);

    const missingRes = await request(app).get(`/api/gyms/${MISSING_UUID}/live`);
    expect(missingRes.status).toBe(404);
  });

  test('5. GET /api/gyms/:id/analytics returns heatmap, plan breakdown, churn, and ratio', async () => {
    const res = await request(app).get(`/api/gyms/${GYM_IDS[0]}/analytics?dateRange=30d`);
    expect(res.status).toBe(200);
    expect(res.body.peak_hours_heatmap).toHaveLength(1);
    expect(res.body.revenue_by_plan).toHaveLength(3);
    expect(res.body.churn_risk_members[0].risk_level).toBe('HIGH');
    expect(res.body.new_vs_renewal.new_pct).toBe(80);
  });

  test('6. GET /api/gyms/:id/analytics returns 400 for unsupported dateRange', async () => {
    const res = await request(app).get(`/api/gyms/${GYM_IDS[0]}/analytics?dateRange=365d`);
    expect(res.status).toBe(400);
  });

  test('7. GET /api/analytics/cross-gym returns all 10 gyms ranked descending', async () => {
    const res = await request(app).get('/api/analytics/cross-gym');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(10);
    expect(res.body[0].rank).toBe(1);
    expect(res.body[0].total_revenue).toBeGreaterThan(res.body[9].total_revenue);
  });

  test('8. GET /api/anomalies returns empty array when no anomalies exist', async () => {
    const res = await request(app).get('/api/anomalies');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test('9. GET /api/anomalies validates query params (400 on invalid severity or gym_id)', async () => {
    const badSev = await request(app).get('/api/anomalies?severity=extreme');
    expect(badSev.status).toBe(400);

    const badGym = await request(app).get('/api/anomalies?gym_id=invalid');
    expect(badGym.status).toBe(400);
  });

  test('10. PATCH /api/anomalies/:id/dismiss returns 403 for critical and 200 for warning', async () => {
    mockAnomaliesState = [
      {
        id: CRITICAL_ANOMALY_ID,
        gym_id: GYM_IDS[2],
        type: 'capacity_breach',
        severity: 'critical',
        message: 'Critical breach',
        resolved: false,
        dismissed: false,
      },
      {
        id: WARNING_ANOMALY_ID,
        gym_id: GYM_IDS[8],
        type: 'revenue_drop',
        severity: 'warning',
        message: 'Revenue drop',
        resolved: false,
        dismissed: false,
      },
    ];

    const critRes = await request(app).patch(`/api/anomalies/${CRITICAL_ANOMALY_ID}/dismiss`);
    expect(critRes.status).toBe(403);

    const warnRes = await request(app).patch(`/api/anomalies/${WARNING_ANOMALY_ID}/dismiss`);
    expect(warnRes.status).toBe(200);
    expect(warnRes.body.dismissed).toBe(true);

    const notFoundRes = await request(app).patch(`/api/anomalies/${MISSING_UUID}/dismiss`);
    expect(notFoundRes.status).toBe(404);
  });

  test('11. POST /api/simulator/start, /stop, and /reset work and validate speed', async () => {
    const badSpeed = await request(app).post('/api/simulator/start').send({ speed: 99 });
    expect(badSpeed.status).toBe(400);

    const startRes = await request(app).post('/api/simulator/start').send({ speed: 5 });
    expect(startRes.status).toBe(200);
    expect(startRes.body).toEqual({ status: 'running', speed: 5 });

    const stopRes = await request(app).post('/api/simulator/stop');
    expect(stopRes.status).toBe(200);
    expect(stopRes.body).toEqual({ status: 'paused' });

    const resetRes = await request(app).post('/api/simulator/reset');
    expect(resetRes.status).toBe(200);
    expect(resetRes.body).toEqual({ status: 'reset' });

    const statusRes = await request(app).get('/api/simulator/status');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.status).toBe('paused');
  });

  test('12. GET /api/analytics/feed, /api/members, and /api/members/churn return structured arrays', async () => {
    const feedRes = await request(app).get('/api/analytics/feed');
    expect(feedRes.status).toBe(200);
    expect(feedRes.body[0].event_type).toBe('CHECKIN_EVENT');

    const membersRes = await request(app).get(`/api/members?gym_id=${GYM_IDS[0]}&status=active`);
    expect(membersRes.status).toBe(200);
    expect(Array.isArray(membersRes.body)).toBe(true);

    const badMembersRes = await request(app).get('/api/members?status=unknown');
    expect(badMembersRes.status).toBe(400);

    const badMemberGym = await request(app).get('/api/members?gym_id=bad');
    expect(badMemberGym.status).toBe(400);

    const churnRes = await request(app).get(`/api/members/churn?gym_id=${GYM_IDS[0]}`);
    expect(churnRes.status).toBe(200);
    expect(churnRes.body[0].risk_level).toBe('HIGH');

    const badChurn = await request(app).get('/api/members/churn?gym_id=bad');
    expect(badChurn.status).toBe(400);
  });

  test('13. WebSocket server accepts connections, tracks client count, and broadcasts CHECKIN_EVENT', (done) => {
    const server = http.createServer(app);
    initWebSocket(server);

    server.listen(0, () => {
      const { port } = server.address();
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);

      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'CONNECTION_ACK') {
          expect(getClientCount()).toBe(1);
          broadcast({
            type: 'CHECKIN_EVENT',
            gym_id: GYM_IDS[0],
            member_name: 'Priya Mehta',
            current_occupancy: 43,
            capacity_pct: 22,
          });
        } else if (msg.type === 'CHECKIN_EVENT') {
          expect(msg.member_name).toBe('Priya Mehta');
          ws.close();
          closeWebSocket();
          expect(getClientCount()).toBe(0);
          server.close(done);
        }
      });
    });
  });

  test('14. Unknown route returns 404 JSON', async () => {
    const res = await request(app).get('/api/nonexistent');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Endpoint not found');
  });
});
