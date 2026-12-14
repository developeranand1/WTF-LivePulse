-- 002_indexes.sql: Performance indexes for WTF LivePulse

-- Partial index for churn risk detection (active members only, covering id/name/gym_id)
CREATE INDEX IF NOT EXISTS idx_members_churn_risk
  ON members (last_checkin_at)
  INCLUDE (id, name, gym_id)
  WHERE status = 'active';

-- Supporting index for gym-level member queries
CREATE INDEX IF NOT EXISTS idx_members_gym_id
  ON members (gym_id);

-- BRIN index for time-series range queries on append-only checkins table
CREATE INDEX IF NOT EXISTS idx_checkins_time_brin
  ON checkins USING BRIN (checked_in);

-- Partial composite index for live occupancy query (Q1)
CREATE INDEX IF NOT EXISTS idx_checkins_live_occupancy
  ON checkins (gym_id, checked_out)
  WHERE checked_out IS NULL;

-- Composite index for per-gym recent checkins and zero-checkin anomaly check
CREATE INDEX IF NOT EXISTS idx_checkins_gym_time
  ON checkins (gym_id, checked_in DESC);

-- Index for member-level checkin history
CREATE INDEX IF NOT EXISTS idx_checkins_member
  ON checkins (member_id, checked_in DESC);

-- Covering composite index for today's revenue query (Q2)
CREATE INDEX IF NOT EXISTS idx_payments_gym_date
  ON payments (gym_id, paid_at DESC)
  INCLUDE (amount, plan_type, payment_type);

-- Covering index for cross-gym revenue comparison (Q5)
CREATE INDEX IF NOT EXISTS idx_payments_date
  ON payments (paid_at DESC)
  INCLUDE (gym_id, amount, plan_type, payment_type);

-- Partial indexes for active anomalies (Q6)
CREATE INDEX IF NOT EXISTS idx_anomalies_active
  ON anomalies (gym_id, detected_at DESC)
  WHERE resolved = FALSE;

CREATE INDEX IF NOT EXISTS idx_anomalies_active_global
  ON anomalies (detected_at DESC)
  WHERE resolved = FALSE;

-- Index for resolved anomalies visible in the last 24h
CREATE INDEX IF NOT EXISTS idx_anomalies_resolved_recent
  ON anomalies (resolved_at DESC)
  WHERE resolved = TRUE;
