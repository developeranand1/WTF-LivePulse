import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { Client } = require('../backend/node_modules/pg');
const { chromium } = require('../frontend/node_modules/playwright');

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const QUERIES = [
  {
    id: 'Q1_live_occupancy',
    title: 'Q1: Live Occupancy - Single Gym (Target < 0.5ms)',
    sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT COUNT(*)
FROM checkins
WHERE gym_id = (SELECT id FROM gyms WHERE name ILIKE '%Bandra%' LIMIT 1)
  AND checked_out IS NULL`,
  },
  {
    id: 'Q2_today_revenue',
    title: 'Q2: Today Revenue - Single Gym (Target < 0.8ms)',
    sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT COALESCE(SUM(amount), 0)
FROM payments
WHERE gym_id = (SELECT id FROM gyms WHERE name ILIKE '%Bandra%' LIMIT 1)
  AND paid_at >= CURRENT_DATE`,
  },
  {
    id: 'Q3_churn_risk',
    title: 'Q3: Churn Risk Members (Target < 1.0ms)',
    sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT id, name, last_checkin_at
FROM members
WHERE status = 'active'
  AND last_checkin_at < NOW() - INTERVAL '45 days'`,
  },
  {
    id: 'Q4_peak_heatmap',
    title: 'Q4: Peak Hour Heatmap 7d (Target < 0.3ms)',
    sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT *
FROM gym_hourly_stats
WHERE gym_id = (SELECT id FROM gyms WHERE name ILIKE '%Bandra%' LIMIT 1)`,
  },
  {
    id: 'Q5_cross_gym_revenue',
    title: 'Q5: Cross-Gym Revenue Comparison (Target < 2.0ms)',
    sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT gym_id, SUM(amount) AS total_revenue
FROM payments
WHERE paid_at >= NOW() - INTERVAL '30 days'
GROUP BY gym_id
ORDER BY total_revenue DESC`,
  },
  {
    id: 'Q6_active_anomalies',
    title: 'Q6: Active Anomalies - All Gyms (Target < 0.3ms)',
    sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT *
FROM anomalies
WHERE resolved = FALSE
ORDER BY detected_at DESC`,
  },
];

async function main() {
  const dbUrl = process.env.DATABASE_URL || 'postgres://wtf@localhost:5433/wtf_livepulse';
  const client = new Client({ connectionString: dbUrl });
  await client.connect();

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1120, height: 560 } });

  for (const q of QUERIES) {
    await client.query(q.sql); // warm buffer cache
    const res = await client.query(q.sql);
    const planText = res.rows.map((r) => r['QUERY PLAN']).join('\n');
    console.log(`=== ${q.id} ===\n${planText}\n`);

    const escaped = planText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const html = `<!doctype html>
<html>
<body style="margin:0;background:#0d1117;color:#e6edf3;font-family:Consolas,monospace;padding:24px;">
  <div style="color:#58a6ff;font-weight:bold;font-size:15px;margin-bottom:12px;">psql (PostgreSQL 18.7) — ${q.title}</div>
  <pre style="margin:0;font-size:13px;line-height:1.45;white-space:pre-wrap;">${escaped}</pre>
</body>
</html>`;
    await page.setContent(html);
    await page.screenshot({
      path: path.join(__dirname, 'screenshots', `${q.id}.png`),
      fullPage: true,
    });
  }

  await browser.close();
  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
