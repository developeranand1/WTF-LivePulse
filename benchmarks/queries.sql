-- WTF LivePulse Benchmark Queries (Q1 - Q6)
-- Run against seeded 90-day dataset with:
--   psql -U wtf -d wtf_livepulse -f benchmarks/queries.sql

\echo '=== Q1: Live Occupancy - Single Gym (Target < 0.5ms, Partial Index idx_checkins_live_occupancy) ==='
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT COUNT(*)
FROM checkins
WHERE gym_id = (SELECT id FROM gyms WHERE name ILIKE '%Bandra%' LIMIT 1)
  AND checked_out IS NULL;

\echo '=== Q2: Today Revenue - Single Gym (Target < 0.8ms, Covering Index idx_payments_gym_date) ==='
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT COALESCE(SUM(amount), 0)
FROM payments
WHERE gym_id = (SELECT id FROM gyms WHERE name ILIKE '%Bandra%' LIMIT 1)
  AND paid_at >= CURRENT_DATE;

\echo '=== Q3: Churn Risk Members (Target < 1ms, Partial Index idx_members_churn_risk) ==='
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT id, name, last_checkin_at
FROM members
WHERE status = 'active'
  AND last_checkin_at < NOW() - INTERVAL '45 days';

\echo '=== Q4: Peak Hour Heatmap 7d (Target < 0.3ms, Materialized View idx_gym_hourly_stats_pk) ==='
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT *
FROM gym_hourly_stats
WHERE gym_id = (SELECT id FROM gyms WHERE name ILIKE '%Bandra%' LIMIT 1);

\echo '=== Q5: Cross-Gym Revenue Comparison (Target < 2ms, Covering Index idx_payments_date) ==='
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT gym_id, SUM(amount) AS total_revenue
FROM payments
WHERE paid_at >= NOW() - INTERVAL '30 days'
GROUP BY gym_id
ORDER BY total_revenue DESC;

\echo '=== Q6: Active Anomalies - All Gyms (Target < 0.3ms, Partial Index idx_anomalies_active_global) ==='
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT *
FROM anomalies
WHERE resolved = FALSE
ORDER BY detected_at DESC;
