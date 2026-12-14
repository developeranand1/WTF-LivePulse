const { SimulatorService, getHourlyTrafficWeight } = require('../../src/services/simulatorService');
const { runAnomalyCheckCycle, listAnomalies } = require('../../src/services/anomalyService');

describe('SimulatorService Full Lifecycle Unit Tests', () => {
  test('simulateCheckin inserts checkin, updates last_checkin_at, and broadcasts CHECKIN_EVENT', async () => {
    const events = [];
    const mockDb = {
      query: jest.fn(async (sql) => {
        if (sql.includes('FROM gyms')) {
          return { rows: [{ id: 'g1', name: 'WTF Gyms — Powai', capacity: 250 }] };
        }
        if (sql.includes('FROM members')) {
          return { rows: [{ id: 'm1', name: 'Aarav Patel' }] };
        }
        if (sql.includes('COUNT(*)')) {
          return { rows: [{ cnt: 50 }] };
        }
        return { rows: [] };
      }),
    };

    const sim = new SimulatorService();
    sim.configure({ db: mockDb, broadcastFn: (e) => events.push(e) });
    const ev = await sim.simulateCheckin();

    expect(ev.type).toBe('CHECKIN_EVENT');
    expect(ev.member_name).toBe('Aarav Patel');
    expect(ev.current_occupancy).toBe(50);
    expect(ev.capacity_pct).toBe(20);
    expect(events).toHaveLength(1);
  });

  test('simulateCheckout closes oldest open checkin and broadcasts CHECKOUT_EVENT', async () => {
    const events = [];
    const mockDb = {
      query: jest.fn(async (sql) => {
        if (sql.includes('FROM checkins c')) {
          return {
            rows: [
              {
                id: 99,
                gym_id: 'g1',
                member_name: 'Diya Nair',
                gym_name: 'WTF Gyms — Powai',
                capacity: 250,
              },
            ],
          };
        }
        if (sql.includes('COUNT(*)')) {
          return { rows: [{ cnt: 49 }] };
        }
        return { rows: [] };
      }),
    };

    const sim = new SimulatorService();
    sim.configure({ db: mockDb, broadcastFn: (e) => events.push(e) });
    const ev = await sim.simulateCheckout();

    expect(ev.type).toBe('CHECKOUT_EVENT');
    expect(ev.member_name).toBe('Diya Nair');
    expect(ev.current_occupancy).toBe(49);
    expect(events).toHaveLength(1);
  });

  test('simulateCheckout falls back to simulateCheckin when no open checkins exist', async () => {
    const mockDb = {
      query: jest.fn(async (sql) => {
        if (sql.includes('FROM checkins c')) return { rows: [] };
        if (sql.includes('FROM gyms')) return { rows: [{ id: 'g1', name: 'Powai', capacity: 250 }] };
        if (sql.includes('FROM members')) return { rows: [{ id: 'm1', name: 'Kabir Das' }] };
        if (sql.includes('COUNT(*)')) return { rows: [{ cnt: 1 }] };
        return { rows: [] };
      }),
    };

    const sim = new SimulatorService();
    sim.configure({ db: mockDb, broadcastFn: () => {} });
    const ev = await sim.simulateCheckout();
    expect(ev.type).toBe('CHECKIN_EVENT');
  });

  test('simulatePayment inserts renewal payment and broadcasts PAYMENT_EVENT', async () => {
    const events = [];
    const mockDb = {
      query: jest.fn(async (sql) => {
        if (sql.includes('FROM members m')) {
          return {
            rows: [
              {
                id: 'm2',
                name: 'Rohan Mehta',
                gym_id: 'g1',
                plan_type: 'quarterly',
                gym_name: 'WTF Gyms — Powai',
              },
            ],
          };
        }
        if (sql.includes('SUM(amount)')) {
          return { rows: [{ total: 19995 }] };
        }
        return { rows: [] };
      }),
    };

    const sim = new SimulatorService();
    sim.configure({ db: mockDb, broadcastFn: (e) => events.push(e) });
    const ev = await sim.simulatePayment();

    expect(ev.type).toBe('PAYMENT_EVENT');
    expect(ev.amount).toBe(3999);
    expect(ev.today_total).toBe(19995);
    expect(events).toHaveLength(1);
  });

  test('tick routes to checkin/checkout/payment and getStatus/reset reflect state', async () => {
    const mockDb = {
      query: jest.fn(async (sql) => {
        if (sql.includes('COUNT(*)')) return { rows: [{ cnt: 10 }] };
        if (sql.includes('FROM gyms')) return { rows: [{ id: 'g1', name: 'Powai', capacity: 250 }] };
        if (sql.includes('FROM members m')) return { rows: [{ id: 'm1', name: 'Neha', gym_id: 'g1', plan_type: 'monthly', gym_name: 'Powai' }] };
        if (sql.includes('FROM members')) return { rows: [{ id: 'm1', name: 'Neha' }] };
        if (sql.includes('FROM checkins c')) return { rows: [{ id: 1, gym_id: 'g1', member_name: 'Neha', gym_name: 'Powai', capacity: 250 }] };
        if (sql.includes('SUM(amount)')) return { rows: [{ total: 1499 }] };
        return { rows: [] };
      }),
    };

    const sim = new SimulatorService();
    sim.configure({ db: mockDb, broadcastFn: () => {} });
    const ev = await sim.tick();
    expect(['CHECKIN_EVENT', 'CHECKOUT_EVENT', 'PAYMENT_EVENT']).toContain(ev.type);

    sim.start(10);
    expect(sim.getStatus()).toEqual({ status: 'running', speed: 10 });
    await sim.reset();
    expect(sim.getStatus()).toEqual({ status: 'paused', speed: 10 });
    expect(getHourlyTrafficWeight(-1)).toBe(0.02);
  });

  test('runAnomalyCheckCycle auto-resolves cleared anomalies and broadcasts ANOMALY_RESOLVED', async () => {
    const resolvedEvents = [];
    const mockDb = {
      query: jest.fn(async (sql) => {
        if (sql.includes('FROM gyms')) {
          return {
            rows: [
              {
                id: 'g1',
                name: 'WTF Gyms — Bandra West',
                capacity: 300,
                status: 'active',
                opens_at: '05:00',
                closes_at: '23:00',
              },
            ],
          };
        }
        if (sql.includes('checked_out IS NULL')) {
          return { rows: [{ gym_id: 'g1', cnt: 120 }] }; // 40% < 85%
        }
        if (sql.includes('MAX(checked_in)')) {
          return { rows: [{ gym_id: 'g1', last_ci: new Date() }] };
        }
        if (sql.includes('WHERE resolved = FALSE')) {
          return {
            rows: [
              {
                id: 'anom-1',
                gym_id: 'g1',
                type: 'capacity_breach',
                severity: 'critical',
                message: 'Old breach',
                detected_at: new Date(),
              },
            ],
          };
        }
        if (sql.includes('SET resolved = TRUE')) {
          return { rows: [{ id: 'anom-1', gym_id: 'g1', resolved_at: new Date() }] };
        }
        return { rows: [] };
      }),
    };

    const res = await runAnomalyCheckCycle(mockDb, (ev) => resolvedEvents.push(ev));
    expect(res.resolved).toHaveLength(1);
    expect(resolvedEvents[0].type).toBe('ANOMALY_RESOLVED');

    await listAnomalies({ gymId: 'g1', severity: 'warning', includeResolved: true }, mockDb);
    expect(mockDb.query).toHaveBeenCalled();
  });
});
