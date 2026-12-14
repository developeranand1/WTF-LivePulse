const {
  evaluateZeroCheckins,
  evaluateCapacityBreach,
  evaluateRevenueDrop,
  runAnomalyCheckCycle,
} = require('../../src/services/anomalyService');
const {
  getHourlyTrafficWeight,
  generateSimulatedEventType,
  SimulatorService,
} = require('../../src/services/simulatorService');

describe('Anomaly Detection Unit Tests', () => {
  const activeGym = {
    id: '11111111-1111-1111-1111-111111111111',
    name: 'WTF Gyms — Velachery',
    status: 'active',
    opens_at: '06:00',
    closes_at: '21:00',
    capacity: 110,
  };

  test('1. zero_checkins triggers during IST operating hours when last checkin > 2 hours ago', () => {
    // 10:00 IST = 04:30 UTC
    const now = new Date('2026-06-15T04:30:00.000Z');
    const lastCheckinAt = new Date(now.getTime() - 130 * 60 * 1000);
    const res = evaluateZeroCheckins({ gym: activeGym, lastCheckinAt, now });
    expect(res.triggered).toBe(true);
    expect(res.type).toBe('zero_checkins');
    expect(res.severity).toBe('warning');
  });

  test('2. zero_checkins does NOT trigger outside operating hours (e.g. 23:30 IST)', () => {
    // 23:30 IST = 18:00 UTC
    const now = new Date('2026-06-15T18:00:00.000Z');
    const lastCheckinAt = new Date(now.getTime() - 180 * 60 * 1000);
    const res = evaluateZeroCheckins({ gym: activeGym, lastCheckinAt, now });
    expect(res.triggered).toBe(false);
  });

  test('3. zero_checkins auto-resolves when a recent checkin is recorded within 2 hours', () => {
    const now = new Date('2026-06-15T05:00:00.000Z');
    const lastCheckinAt = new Date(now.getTime() - 15 * 60 * 1000);
    const res = evaluateZeroCheckins({ gym: activeGym, lastCheckinAt, now });
    expect(res.triggered).toBe(false);
    expect(res.shouldResolve).toBe(true);
  });

  test('4. zero_checkins resolves when gym is inactive or in maintenance', () => {
    const now = new Date('2026-06-15T05:00:00.000Z');
    const res = evaluateZeroCheckins({
      gym: { ...activeGym, status: 'maintenance' },
      lastCheckinAt: null,
      now,
    });
    expect(res.triggered).toBe(false);
    expect(res.shouldResolve).toBe(true);
  });

  test('5. capacity_breach triggers critical when occupancy > 90% of capacity', () => {
    const res = evaluateCapacityBreach({
      gymName: 'WTF Gyms — Bandra West',
      currentOccupancy: 276,
      capacity: 300,
    });
    expect(res.triggered).toBe(true);
    expect(res.type).toBe('capacity_breach');
    expect(res.severity).toBe('critical');
  });

  test('6. capacity_breach holds in hysteresis band (85%–90%) without triggering or resolving', () => {
    const res = evaluateCapacityBreach({
      gymName: 'WTF Gyms — Bandra West',
      currentOccupancy: 264, // 88%
      capacity: 300,
    });
    expect(res.triggered).toBe(false);
    expect(res.shouldResolve).toBe(false);
  });

  test('7. capacity_breach auto-resolves when occupancy drops below 85%', () => {
    const res = evaluateCapacityBreach({
      gymName: 'WTF Gyms — Bandra West',
      currentOccupancy: 240, // 80%
      capacity: 300,
    });
    expect(res.triggered).toBe(false);
    expect(res.shouldResolve).toBe(true);
  });

  test('8. revenue_drop triggers warning when today revenue is >= 30% below last week', () => {
    const res = evaluateRevenueDrop({
      gymName: 'WTF Gyms — Salt Lake',
      todayRevenue: 1499,
      lastWeekRevenue: 20000,
    });
    expect(res.triggered).toBe(true);
    expect(res.type).toBe('revenue_drop');
    expect(res.severity).toBe('warning');
  });

  test('9. revenue_drop auto-resolves when revenue recovers within 20% of last week', () => {
    const res = evaluateRevenueDrop({
      gymName: 'WTF Gyms — Salt Lake',
      todayRevenue: 16500,
      lastWeekRevenue: 20000,
    });
    expect(res.triggered).toBe(false);
    expect(res.shouldResolve).toBe(true);
  });

  test('10. runAnomalyCheckCycle inserts triggered anomalies and broadcasts ANOMALY_DETECTED', async () => {
    const broadcasted = [];
    const mockDb = {
      query: jest.fn(async (sql) => {
        if (sql.includes('FROM gyms')) {
          return {
            rows: [
              {
                id: '33333333-3333-3333-3333-333333333333',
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
          return { rows: [{ gym_id: '33333333-3333-3333-3333-333333333333', cnt: 280 }] };
        }
        if (sql.includes('MAX(checked_in)')) {
          return { rows: [{ gym_id: '33333333-3333-3333-3333-333333333333', last_ci: new Date() }] };
        }
        if (sql.includes('INSERT INTO anomalies')) {
          return {
            rows: [
              {
                id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
                gym_id: '33333333-3333-3333-3333-333333333333',
                type: 'capacity_breach',
                severity: 'critical',
                message: 'breach',
                resolved: false,
                dismissed: false,
                detected_at: new Date(),
                resolved_at: null,
              },
            ],
          };
        }
        return { rows: [] };
      }),
    };

    const result = await runAnomalyCheckCycle(mockDb, (ev) => broadcasted.push(ev));
    expect(result.created.length).toBe(1);
    expect(broadcasted[0].type).toBe('ANOMALY_DETECTED');
    expect(broadcasted[0].severity).toBe('critical');
  });

  test('11. simulator hourly traffic weights peak in morning (7-9) and evening (17-20) vs afternoon/night', () => {
    expect(getHourlyTrafficWeight(8)).toBe(1.0);
    expect(getHourlyTrafficWeight(18)).toBe(0.9);
    expect(getHourlyTrafficWeight(15)).toBe(0.2);
    expect(getHourlyTrafficWeight(2)).toBeLessThan(0.05);
  });

  test('12. simulator validates speed and start/stop lifecycle', () => {
    const sim = new SimulatorService();
    expect(() => sim.start(3)).toThrow('Speed must be 1, 5, or 10');
    const started = sim.start(5);
    expect(started).toEqual({ status: 'running', speed: 5 });
    const stopped = sim.stop();
    expect(stopped.status).toBe('paused');
    expect(generateSimulatedEventType(8, 10, () => 0.99)).toBe('CHECKIN');
    expect(generateSimulatedEventType(8, 10, () => 0.1)).toBe('CHECKOUT');
  });
});
