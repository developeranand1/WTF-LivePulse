const crypto = require('crypto');
const pool = require('../pool');

const GYMS_SPEC = [
  { name: 'WTF Gyms — Lajpat Nagar', city: 'New Delhi', address: 'Block J, Lajpat Nagar II, New Delhi', capacity: 220, opens_at: '05:30', closes_at: '22:30', memberCount: 650, planMix: [0.50, 0.30, 0.20], activePct: 0.88, openCheckins: 9, revMin: 250000, revMax: 400000 },
  { name: 'WTF Gyms — Connaught Place', city: 'New Delhi', address: 'Outer Circle, Connaught Place, New Delhi', capacity: 180, opens_at: '06:00', closes_at: '22:00', memberCount: 550, planMix: [0.40, 0.40, 0.20], activePct: 0.85, openCheckins: 8, revMin: 200000, revMax: 350000 },
  { name: 'WTF Gyms — Bandra West', city: 'Mumbai', address: 'Linking Road, Bandra West, Mumbai', capacity: 300, opens_at: '05:00', closes_at: '23:00', memberCount: 750, planMix: [0.40, 0.40, 0.20], activePct: 0.90, openCheckins: 276, revMin: 350000, revMax: 550000 },
  { name: 'WTF Gyms — Powai', city: 'Mumbai', address: 'Hiranandani Gardens, Powai, Mumbai', capacity: 250, opens_at: '05:30', closes_at: '22:30', memberCount: 600, planMix: [0.40, 0.40, 0.20], activePct: 0.87, openCheckins: 12, revMin: 300000, revMax: 480000 },
  { name: 'WTF Gyms — Indiranagar', city: 'Bengaluru', address: '100 Feet Road, Indiranagar, Bengaluru', capacity: 200, opens_at: '05:30', closes_at: '22:00', memberCount: 550, planMix: [0.40, 0.40, 0.20], activePct: 0.89, openCheckins: 8, revMin: 220000, revMax: 380000 },
  { name: 'WTF Gyms — Koramangala', city: 'Bengaluru', address: '80 Feet Road, Koramangala, Bengaluru', capacity: 180, opens_at: '06:00', closes_at: '22:00', memberCount: 500, planMix: [0.40, 0.40, 0.20], activePct: 0.86, openCheckins: 7, revMin: 180000, revMax: 300000 },
  { name: 'WTF Gyms — Banjara Hills', city: 'Hyderabad', address: 'Road No. 12, Banjara Hills, Hyderabad', capacity: 160, opens_at: '06:00', closes_at: '22:00', memberCount: 450, planMix: [0.50, 0.30, 0.20], activePct: 0.84, openCheckins: 6, revMin: 150000, revMax: 250000 },
  { name: 'WTF Gyms — Sector 18 Noida', city: 'Noida', address: 'Pocket J, Sector 18, Noida', capacity: 140, opens_at: '06:00', closes_at: '21:30', memberCount: 400, planMix: [0.60, 0.25, 0.15], activePct: 0.82, openCheckins: 5, revMin: 120000, revMax: 200000 },
  { name: 'WTF Gyms — Salt Lake', city: 'Kolkata', address: 'Sector V, Salt Lake, Kolkata', capacity: 120, opens_at: '06:00', closes_at: '21:00', memberCount: 300, planMix: [0.60, 0.30, 0.10], activePct: 0.80, openCheckins: 5, revMin: 90000, revMax: 150000 },
  { name: 'WTF Gyms — Velachery', city: 'Chennai', address: 'Velachery Bypass Road, Chennai', capacity: 110, opens_at: '06:00', closes_at: '21:00', memberCount: 250, planMix: [0.60, 0.30, 0.10], activePct: 0.78, openCheckins: 0, revMin: 80000, revMax: 130000 },
];

const PLAN_PRICES = {
  monthly: 1499,
  quarterly: 3999,
  annual: 11999,
};

const PLAN_DAYS = {
  monthly: 30,
  quarterly: 90,
  annual: 365,
};

const FIRST_NAMES = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan', 'Krishna', 'Ishaan',
  'Shaurya', 'Atharv', 'Advik', 'Pranav', 'Kabir', 'Rohan', 'Rahul', 'Ankit', 'Vikram', 'Siddharth',
  'Karan', 'Nikhil', 'Varun', 'Dev', 'Harsh', 'Yash', 'Manish', 'Deepak', 'Saurabh', 'Gaurav',
  'Ananya', 'Diya', 'Saanvi', 'Aadhya', 'Pari', 'Myra', 'Ira', 'Navya', 'Meera', 'Riya',
  'Priya', 'Neha', 'Pooja', 'Sneha', 'Kavya', 'Shreya', 'Aditi', 'Nisha', 'Tanvi', 'Kritika',
];

const LAST_NAMES = [
  'Sharma', 'Verma', 'Gupta', 'Mehta', 'Patel', 'Reddy', 'Nair', 'Iyer', 'Menon', 'Rao',
  'Singh', 'Kumar', 'Yadav', 'Joshi', 'Kulkarni', 'Deshmukh', 'Agarwal', 'Bansal', 'Kapoor', 'Malhotra',
  'Chopra', 'Khanna', 'Bhatia', 'Bose', 'Sen', 'Chatterjee', 'Mukherjee', 'Das', 'Pillai', 'Krishnan',
];

// Hour weights matching Section 4.1
const HOUR_WEIGHTS = [
  0.00, 0.00, 0.00, 0.00, 0.00, // 00-04
  0.40, 0.60,                   // 05, 06
  1.00, 1.00, 1.00,             // 07-09 Peak
  0.40, 0.40,                   // 10-11
  0.30, 0.30,                   // 12-13
  0.20, 0.20, 0.20,             // 14-16
  0.90, 0.90, 0.90, 0.90,       // 17-20 Evening Peak
  0.35, 0.25,                   // 21-22
  0.00,                         // 23
];

// Day-of-week multipliers matching Section 4.2 (0=Sun .. 6=Sat)
const DOW_WEIGHTS = [0.45, 1.00, 0.95, 0.90, 0.95, 0.85, 0.70];

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function parseTimeMinutes(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

function getWeightedHour(opensMin, closesMin) {
  const validHours = [];
  let totalWeight = 0;
  for (let h = 0; h < 24; h++) {
    const startMin = h * 60;
    const endMin = h * 60 + 59;
    if (endMin < opensMin || startMin >= closesMin) continue;
    const w = HOUR_WEIGHTS[h];
    if (w > 0) {
      validHours.push({ h, w });
      totalWeight += w;
    }
  }
  let r = Math.random() * totalWeight;
  for (const item of validHours) {
    r -= item.w;
    if (r <= 0) {
      const minMinute = Math.max(0, opensMin - item.h * 60);
      const maxMinute = Math.min(59, closesMin - 1 - item.h * 60);
      const m = randInt(minMinute, Math.max(minMinute, maxMinute));
      return { hour: item.h, minute: m };
    }
  }
  return { hour: 7, minute: 30 };
}

function getIstMidnightUtc(now = new Date()) {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffsetMs);
  const istMidnight = Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate(),
    0, 0, 0, 0
  );
  return new Date(istMidnight - istOffsetMs);
}

async function seedDatabase(clientPool = pool) {
  const client = await clientPool.connect();
  try {
    const existing = await client.query('SELECT COUNT(*)::int AS count FROM gyms');
    if (existing.rows[0].count >= 10) {
      const memberCheck = await client.query('SELECT COUNT(*)::int AS count FROM members');
      if (memberCheck.rows[0].count >= 5000) {
        console.log('[Seed] Database already seeded. Skipping.');
        return { seeded: false };
      }
    }

    const now = new Date();
    const istTodayStart = getIstMidnightUtc(now);
    const msPerDay = 24 * 60 * 60 * 1000;
    const msPerMin = 60 * 1000;

    console.log('Seeding gyms...');
    const gyms = [];
    for (const g of GYMS_SPEC) {
      const res = await client.query(
        `INSERT INTO gyms (name, city, address, capacity, status, opens_at, closes_at)
         VALUES ($1, $2, $3, $4, 'active', $5::time, $6::time)
         ON CONFLICT (name) DO UPDATE SET capacity = EXCLUDED.capacity
         RETURNING id, name, city, capacity, opens_at, closes_at`,
        [g.name, g.city, g.address, g.capacity, g.opens_at, g.closes_at]
      );
      gyms.push({ ...g, id: res.rows[0].id });
    }
    console.log('Seeding gyms... done');

    console.log('Seeding 5000 members...');
    const allMembers = [];
    let memberSeq = 1;
    let highRiskRemaining = 175;
    let criticalRiskRemaining = 100;

    // Distribute churn risk proportionally across gyms
    for (const gym of gyms) {
      const total = gym.memberCount;
      const monthlyCount = Math.round(total * gym.planMix[0]);
      const quarterlyCount = Math.round(total * gym.planMix[1]);
      const annualCount = total - monthlyCount - quarterlyCount;

      const planPool = [
        ...Array(monthlyCount).fill('monthly'),
        ...Array(quarterlyCount).fill('quarterly'),
        ...Array(annualCount).fill('annual'),
      ];

      const activeCount = Math.round(total * gym.activePct);
      const inactiveCount = Math.round((total - activeCount) * 0.67);

      const gymHighTarget = Math.min(highRiskRemaining, Math.max(10, Math.round((total / 5000) * 175)));
      const gymCritTarget = Math.min(criticalRiskRemaining, Math.max(6, Math.round((total / 5000) * 100)));
      highRiskRemaining -= gymHighTarget;
      criticalRiskRemaining -= gymCritTarget;

      for (let i = 0; i < total; i++) {
        const id = crypto.randomUUID();
        const first = FIRST_NAMES[randInt(0, FIRST_NAMES.length - 1)];
        const last = LAST_NAMES[randInt(0, LAST_NAMES.length - 1)];
        const name = `${first} ${last}`;
        const email = `${first.toLowerCase()}.${last.toLowerCase()}${memberSeq}@gmail.com`;
        const phone = `${[9, 8, 7][memberSeq % 3]}${String(100000000 + ((memberSeq * 7919) % 899999999)).slice(0, 9)}`;
        memberSeq++;

        const planType = planPool[i];
        const status =
          i < activeCount
            ? 'active'
            : i < activeCount + inactiveCount
            ? 'inactive'
            : 'frozen';

        let churnTier = 'healthy';
        if (status === 'active') {
          if (i < gymCritTarget) churnTier = 'critical';
          else if (i < gymCritTarget + gymHighTarget) churnTier = 'high';
        }

        // 18% renewals -> ~5,900 total payments (within 5,000-6,000 V6 target)
        const memberType = i % 100 < 18 ? 'renewal' : 'new';

        // Joined date placement engineered for realistic 30-day revenue within Section 5.3 ranges (~12.5% in last 30d)
        let joinedAt;
        if (status === 'inactive') {
          const daysAgo = randInt(91, 180);
          joinedAt = new Date(now.getTime() - daysAgo * msPerDay - randInt(0, 86400) * 1000);
        } else if (churnTier !== 'healthy') {
          const daysAgo = randInt(72, 90);
          joinedAt = new Date(now.getTime() - daysAgo * msPerDay - randInt(0, 43200) * 1000);
        } else if (memberType === 'renewal') {
          const daysAgo = randInt(91, 165);
          joinedAt = new Date(now.getTime() - daysAgo * msPerDay - randInt(0, 43200) * 1000);
        } else {
          // ~19% of new members in last 1-29 days keeps all 10 gyms inside Section 5.3 30-day revenue ranges
          const inLast30 = Math.random() < 0.19;
          const daysAgo = inLast30 ? randInt(1, 29) : randInt(31, 89);
          joinedAt = new Date(now.getTime() - daysAgo * msPerDay - randInt(0, 43200) * 1000);
        }

        const planExpiresAt = new Date(joinedAt.getTime() + PLAN_DAYS[planType] * msPerDay * (memberType === 'renewal' ? 2 : 1));

        allMembers.push({
          id,
          gym_id: gym.id,
          gym_name: gym.name,
          name,
          email,
          phone,
          plan_type: planType,
          member_type: memberType,
          status,
          churnTier,
          joined_at: joinedAt,
          plan_expires_at: planExpiresAt,
        });
      }
    }

    // Batch insert members using UNNEST
    const BATCH = 1000;
    for (let i = 0; i < allMembers.length; i += BATCH) {
      const slice = allMembers.slice(i, i + BATCH);
      await client.query(
        `INSERT INTO members (id, gym_id, name, email, phone, plan_type, member_type, status, joined_at, plan_expires_at)
         SELECT * FROM UNNEST(
           $1::uuid[], $2::uuid[], $3::text[], $4::text[], $5::text[],
           $6::text[], $7::text[], $8::text[], $9::timestamptz[], $10::timestamptz[]
         )
         ON CONFLICT (email) DO NOTHING`,
        [
          slice.map((m) => m.id),
          slice.map((m) => m.gym_id),
          slice.map((m) => m.name),
          slice.map((m) => m.email),
          slice.map((m) => m.phone),
          slice.map((m) => m.plan_type),
          slice.map((m) => m.member_type),
          slice.map((m) => m.status),
          slice.map((m) => m.joined_at),
          slice.map((m) => m.plan_expires_at),
        ]
      );
    }
    console.log('Seeding 5000 members... done');

    console.log('Seeding payments...');
    const payments = [];
    const saltLakeGym = gyms.find((g) => g.name.includes('Salt Lake'));

    // Track Salt Lake specific anomaly setup (Section 6.3)
    let saltLakeLastWeekCount = 0;
    let saltLakeTodayCount = 0;

    for (const m of allMembers) {
      const isSaltLake = m.gym_id === saltLakeGym.id;
      const amount = PLAN_PRICES[m.plan_type];

      let firstPaidAt = new Date(m.joined_at.getTime() + randInt(-5, 5) * msPerMin);
      if (firstPaidAt >= now) firstPaidAt = new Date(now.getTime() - 2 * msPerDay);

      // Avoid accidental today payments on Salt Lake
      if (isSaltLake && firstPaidAt >= istTodayStart) {
        firstPaidAt = new Date(istTodayStart.getTime() - randInt(2, 20) * msPerDay);
      }

      payments.push({
        id: crypto.randomUUID(),
        member_id: m.id,
        gym_id: m.gym_id,
        amount,
        plan_type: m.plan_type,
        payment_type: 'new',
        paid_at: firstPaidAt,
      });

      if (m.member_type === 'renewal') {
        let secondPaidAt = new Date(m.joined_at.getTime() + PLAN_DAYS[m.plan_type] * msPerDay);
        if (secondPaidAt >= now) {
          secondPaidAt = new Date(now.getTime() - randInt(31, 60) * msPerDay);
        }
        // Keep ~12% in last 30 days
        if (secondPaidAt >= new Date(now.getTime() - 30 * msPerDay) && Math.random() > 0.15) {
          secondPaidAt = new Date(now.getTime() - randInt(31, 65) * msPerDay);
        }

        if (isSaltLake && saltLakeLastWeekCount < 9) {
          // Place 9 payments on exact same day last week (totalling >= 15,000)
          const lastWeekStart = new Date(istTodayStart.getTime() - 7 * msPerDay);
          secondPaidAt = new Date(lastWeekStart.getTime() + randInt(7, 19) * 3600 * 1000);
          saltLakeLastWeekCount++;
        } else if (isSaltLake && secondPaidAt >= istTodayStart) {
          secondPaidAt = new Date(istTodayStart.getTime() - randInt(10, 25) * msPerDay);
        }

        payments.push({
          id: crypto.randomUUID(),
          member_id: m.id,
          gym_id: m.gym_id,
          amount,
          plan_type: m.plan_type,
          payment_type: 'renewal',
          paid_at: secondPaidAt,
        });
      } else if (isSaltLake && saltLakeTodayCount === 0 && m.plan_type === 'monthly') {
        // Exactly 1 small payment today (₹1,499 <= ₹3,000) for Salt Lake Scenario C
        const todayPayment = payments[payments.length - 1];
        todayPayment.paid_at = new Date(Math.max(istTodayStart.getTime() + 3600 * 1000, now.getTime() - 90 * msPerMin));
        if (todayPayment.paid_at >= now) {
          todayPayment.paid_at = new Date(now.getTime() - 30 * msPerMin);
        }
        saltLakeTodayCount++;
      }
    }

    // Ensure Salt Lake has >= 9 payments 7 days ago if renewals didn't reach 9
    if (saltLakeLastWeekCount < 9) {
      const slPayments = payments.filter((p) => p.gym_id === saltLakeGym.id && p.paid_at < istTodayStart);
      const lastWeekStart = new Date(istTodayStart.getTime() - 7 * msPerDay);
      for (let k = 0; k < slPayments.length && saltLakeLastWeekCount < 9; k++) {
        slPayments[k].paid_at = new Date(lastWeekStart.getTime() + randInt(7, 19) * 3600 * 1000);
        saltLakeLastWeekCount++;
      }
    }

    // Ensure non-Salt-Lake gyms have healthy today revenue matching last week same day (Scenario C isolation)
    // AND calibrate every gym's 30-day revenue cleanly inside Section 5.3 [revMin, revMax]
    const lastWeekStart = new Date(istTodayStart.getTime() - 7 * msPerDay);
    const lastWeekEnd = new Date(lastWeekStart.getTime() + msPerDay);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * msPerDay);

    for (const gym of gyms) {
      const gymPayments = payments.filter((p) => p.gym_id === gym.id);
      let rev30 = gymPayments.filter((p) => p.paid_at >= thirtyDaysAgo).reduce((s, p) => s + p.amount, 0);

      // Trim excess 30d payments back to 35-70 days ago if above revMax
      if (rev30 > gym.revMax * 0.92) {
        const recentNonCritical = gymPayments.filter(
          (p) => p.paid_at >= thirtyDaysAgo && p.paid_at < istTodayStart && !(gym.id === saltLakeGym.id && p.paid_at >= lastWeekStart && p.paid_at < lastWeekEnd)
        );
        for (const p of recentNonCritical) {
          if (rev30 <= (gym.revMin + gym.revMax) / 2) break;
          p.paid_at = new Date(now.getTime() - randInt(35, 75) * msPerDay);
          rev30 -= p.amount;
        }
      }

      // Boost 30d payments if below revMin
      if (rev30 < gym.revMin * 1.05) {
        const olderPool = gymPayments.filter((p) => p.paid_at < thirtyDaysAgo);
        for (const p of olderPool) {
          if (rev30 >= (gym.revMin + gym.revMax) / 2) break;
          if (gym.id === saltLakeGym.id) {
            p.paid_at = new Date(now.getTime() - randInt(10, 25) * msPerDay);
          } else {
            p.paid_at = new Date(now.getTime() - randInt(2, 25) * msPerDay);
          }
          rev30 += p.amount;
        }
      }

      if (gym.id === saltLakeGym.id) continue;
      const lastWeekRev = gymPayments
        .filter((p) => p.paid_at >= lastWeekStart && p.paid_at < lastWeekEnd)
        .reduce((s, p) => s + p.amount, 0);
      let todayRev = gymPayments
        .filter((p) => p.paid_at >= istTodayStart)
        .reduce((s, p) => s + p.amount, 0);

      if (lastWeekRev > 0 && todayRev < lastWeekRev * 0.95) {
        const candidates = gymPayments.filter(
          (p) => p.paid_at >= new Date(now.getTime() - 25 * msPerDay) && p.paid_at < istTodayStart && !(p.paid_at >= lastWeekStart && p.paid_at < lastWeekEnd)
        );
        for (const cand of candidates) {
          if (todayRev >= lastWeekRev * 0.95) break;
          const spanMs = Math.max(60000, now.getTime() - istTodayStart.getTime() - 10 * msPerMin);
          cand.paid_at = new Date(istTodayStart.getTime() + randInt(1, Math.floor(spanMs / 1000)) * 1000);
          todayRev += cand.amount;
        }
      }
    }

    for (let i = 0; i < payments.length; i += BATCH) {
      const slice = payments.slice(i, i + BATCH);
      await client.query(
        `INSERT INTO payments (id, member_id, gym_id, amount, plan_type, payment_type, paid_at)
         SELECT * FROM UNNEST($1::uuid[], $2::uuid[], $3::uuid[], $4::numeric[], $5::text[], $6::text[], $7::timestamptz[])`,
        [
          slice.map((p) => p.id),
          slice.map((p) => p.member_id),
          slice.map((p) => p.gym_id),
          slice.map((p) => p.amount),
          slice.map((p) => p.plan_type),
          slice.map((p) => p.payment_type),
          slice.map((p) => p.paid_at),
        ]
      );
    }
    console.log(`Seeding payments (${payments.length})... done`);

    console.log('Seeding 90 days of check-ins...');
    const membersByGym = new Map();
    for (const gym of gyms) membersByGym.set(gym.id, { healthy: [], high: [], critical: [] });
    for (const m of allMembers) {
      const bucket = membersByGym.get(m.gym_id);
      if (m.churnTier === 'critical') bucket.critical.push(m);
      else if (m.churnTier === 'high') bucket.high.push(m);
      else if (m.status === 'active') bucket.healthy.push(m);
    }

    const checkins = [];
    const targetTotalHistorical = 270000;
    const totalMembers = 5000;
    const istOffsetMs = 5.5 * 60 * 60 * 1000;

    for (const gym of gyms) {
      const opensMin = parseTimeMinutes(gym.opens_at);
      const closesMin = parseTimeMinutes(gym.closes_at);
      const gymShare = gym.memberCount / totalMembers;
      const gymTarget = Math.round(targetTotalHistorical * gymShare);
      const bucket = membersByGym.get(gym.id);
      const isVelachery = gym.name.includes('Velachery');

      // Calculate total day weights over 90 days
      const dayWeights = [];
      let sumDayWeights = 0;
      for (let d = 89; d >= 1; d--) {
        const dayUtc = new Date(istTodayStart.getTime() - d * msPerDay);
        const dayIst = new Date(dayUtc.getTime() + istOffsetMs);
        const dow = dayIst.getUTCDay();
        const w = DOW_WEIGHTS[dow];
        dayWeights.push({ d, dayUtc, w });
        sumDayWeights += w;
      }

      for (const dw of dayWeights) {
        const dayCount = Math.round((dw.w / sumDayWeights) * gymTarget);
        const eligible = [...bucket.healthy];
        // Include churn-risk members only on days older than their threshold
        if (dw.d >= 46) eligible.push(...bucket.high);
        if (dw.d >= 62) eligible.push(...bucket.critical);
        if (eligible.length === 0) continue;

        for (let c = 0; c < dayCount; c++) {
          const m = eligible[randInt(0, eligible.length - 1)];
          const { hour, minute } = getWeightedHour(opensMin, closesMin);
          // Convert IST hour:minute on dw.dayUtc back to UTC timestamp
          const checkedIn = new Date(dw.dayUtc.getTime() + (hour * 60 + minute) * msPerMin);
          const sessionMin = randInt(45, 90);
          const checkedOut = new Date(checkedIn.getTime() + sessionMin * msPerMin);
          checkins.push({ member_id: m.id, gym_id: gym.id, checked_in: checkedIn, checked_out: checkedOut });
        }
      }

      // Guarantee every high-risk member has a checkin between 46 and 58 days ago
      for (const m of bucket.high) {
        const d = randInt(46, 58);
        const dayUtc = new Date(istTodayStart.getTime() - d * msPerDay);
        const { hour, minute } = getWeightedHour(opensMin, closesMin);
        const checkedIn = new Date(dayUtc.getTime() + (hour * 60 + minute) * msPerMin);
        checkins.push({
          member_id: m.id,
          gym_id: gym.id,
          checked_in: checkedIn,
          checked_out: new Date(checkedIn.getTime() + randInt(45, 90) * msPerMin),
        });
      }

      // Guarantee every critical-risk member has a checkin between 62 and 82 days ago
      for (const m of bucket.critical) {
        const d = randInt(62, 82);
        const dayUtc = new Date(istTodayStart.getTime() - d * msPerDay);
        const { hour, minute } = getWeightedHour(opensMin, closesMin);
        const checkedIn = new Date(dayUtc.getTime() + (hour * 60 + minute) * msPerMin);
        checkins.push({
          member_id: m.id,
          gym_id: gym.id,
          checked_in: checkedIn,
          checked_out: new Date(checkedIn.getTime() + randInt(45, 90) * msPerMin),
        });
      }

      // Velachery Scenario A: most recent check-in at least 2h 20m before seed time, 0 open check-ins
      if (isVelachery && bucket.healthy.length > 0) {
        const m = bucket.healthy[0];
        const checkedIn = new Date(now.getTime() - 145 * msPerMin);
        checkins.push({
          member_id: m.id,
          gym_id: gym.id,
          checked_in: checkedIn,
          checked_out: new Date(checkedIn.getTime() + 45 * msPerMin),
        });
      }

      // Open check-ins (currently inside gym)
      const openPool = bucket.healthy.slice(0, gym.openCheckins);
      for (const m of openPool) {
        const checkedIn = new Date(now.getTime() - randInt(5, 85) * msPerMin);
        checkins.push({
          member_id: m.id,
          gym_id: gym.id,
          checked_in: checkedIn,
          checked_out: null,
        });
      }
    }

    const CHECKIN_BATCH = 10000;
    for (let i = 0; i < checkins.length; i += CHECKIN_BATCH) {
      const slice = checkins.slice(i, i + CHECKIN_BATCH);
      await client.query(
        `INSERT INTO checkins (member_id, gym_id, checked_in, checked_out)
         SELECT * FROM UNNEST($1::uuid[], $2::uuid[], $3::timestamptz[], $4::timestamptz[])`,
        [
          slice.map((c) => c.member_id),
          slice.map((c) => c.gym_id),
          slice.map((c) => c.checked_in),
          slice.map((c) => c.checked_out),
        ]
      );
    }
    console.log(`Seeding 90 days of check-ins (${checkins.length})... done`);

    console.log('Syncing members.last_checkin_at from checkins...');
    await client.query(`
      UPDATE members m
      SET last_checkin_at = sub.max_ci
      FROM (
        SELECT member_id, MAX(checked_in) AS max_ci
        FROM checkins
        GROUP BY member_id
      ) sub
      WHERE m.id = sub.member_id
    `);

    console.log('Refreshing materialized view gym_hourly_stats...');
    await client.query('REFRESH MATERIALIZED VIEW gym_hourly_stats');

    console.log('Seeding complete!');
    return { seeded: true, checkins: checkins.length, payments: payments.length };
  } finally {
    client.release();
  }
}

if (require.main === module) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Seed] Failed:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase, GYMS_SPEC, PLAN_PRICES };
