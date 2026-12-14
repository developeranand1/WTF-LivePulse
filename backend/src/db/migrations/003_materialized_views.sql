-- 003_materialized_views.sql: Peak hours heatmap materialized view

CREATE MATERIALIZED VIEW IF NOT EXISTS gym_hourly_stats AS
  SELECT
    gym_id,
    EXTRACT(DOW FROM checked_in AT TIME ZONE 'Asia/Kolkata')::INTEGER  AS day_of_week,
    EXTRACT(HOUR FROM checked_in AT TIME ZONE 'Asia/Kolkata')::INTEGER AS hour_of_day,
    COUNT(*)::INTEGER                                                  AS checkin_count
  FROM checkins
  WHERE checked_in >= NOW() - INTERVAL '7 days'
  GROUP BY gym_id, day_of_week, hour_of_day;

CREATE UNIQUE INDEX IF NOT EXISTS idx_gym_hourly_stats_pk
  ON gym_hourly_stats (gym_id, day_of_week, hour_of_day);
