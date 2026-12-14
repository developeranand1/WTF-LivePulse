# WTF LivePulse — Real-Time Multi-Gym Intelligence Engine

Real-time multi-gym operations dashboard, analytics engine, automated anomaly detector, and live event simulator built with PostgreSQL 15, Node.js 20 + Express + `ws`, and React 18 + Vite + Recharts.

---

## 1. Quick Start

### Prerequisites
- Docker Desktop (with Docker Compose v2)

### Launch Everything (Zero Manual Steps)
```bash
docker compose up
```

Services started automatically:
- **PostgreSQL 15** (`localhost:5432`) — auto-runs schema, index, and materialized view migrations from `backend/src/db/migrations/` on first boot
- **Backend API & WebSocket** (`http://localhost:3001`, `ws://localhost:3001/ws`) — automatically checks and seeds 10 gyms, 5,000 members, ~270,000 check-ins, and ~5,900 payments on cold start, then launches the 30s anomaly detection loop
- **Frontend Dashboard** (`http://localhost:3000`) — served via Nginx with reverse proxy for `/api` and `/ws`

### Running Tests Locally
```bash
# Backend Unit & Integration Tests (Jest + Supertest + Coverage)
cd backend && npm test

# Frontend E2E Tests (Playwright headless)
cd frontend && npx playwright test
```

---

## 2. Architecture Decisions

### Database Indexing Strategy
- **Partial Index (`idx_checkins_live_occupancy`)** on `checkins (gym_id, checked_out) WHERE checked_out IS NULL`: Only open gym sessions (~100–350 rows out of 270k+) are indexed, keeping the index tiny in shared buffers and ensuring `O(1)` live occupancy counts.
- **BRIN Index (`idx_checkins_time_brin`)** on `checkins USING BRIN (checked_in)`: `checkins` is append-only in time order. A BRIN index stores min/max timestamp ranges per 128-page block at ~1% of a B-Tree's footprint while eliminating sequential scans on historical range queries.
- **Composite + Covering Indexes (`idx_payments_gym_date`, `idx_payments_date`)**: Include `(amount, plan_type, payment_type)` and `(gym_id, amount, plan_type, payment_type)` via PostgreSQL `INCLUDE` so `Q2` (today's single-gym revenue) and `Q5` (30-day cross-gym ranking) execute as **Index-Only Scans** with zero heap fetches.
- **Partial Index (`idx_members_churn_risk`)** on `members (last_checkin_at) INCLUDE (id, name, gym_id) WHERE status = 'active'`: Filters out inactive/frozen members at index level so 45+ day churn detection avoids scanning the full 5,000-row table.
- **Partial Indexes (`idx_anomalies_active`, `idx_anomalies_active_global`)** `WHERE resolved = FALSE`: Keeps active anomaly polling and per-gym checks sub-millisecond even as historical resolved anomalies accumulate.
- **Materialized View (`gym_hourly_stats`)**: Pre-aggregates 7-day check-in counts by `(gym_id, day_of_week, hour_of_day)` in `Asia/Kolkata` (IST) with a unique index for `REFRESH MATERIALIZED VIEW CONCURRENTLY` every 15 minutes.

### Real-Time & Timezone Design
- **Native WebSockets (`ws`)**: The backend broadcasts `CHECKIN_EVENT`, `CHECKOUT_EVENT`, `PAYMENT_EVENT`, `ANOMALY_DETECTED`, and `ANOMALY_RESOLVED` events directly to connected clients without polling. If the socket drops, the UI immediately flips the live indicator dot to red.
- **IST Operating Hours (`Asia/Kolkata`)**: Gym operating hours (`05:00–23:00`) and daily revenue rollups (`today_revenue`) are anchored to IST midnight rather than container UTC so anomaly detection and daily tickers remain accurate in Docker deployments.
- **Idempotent Batch Seeding**: `seed.js` uses PostgreSQL `UNNEST(...)` batch inserts (1,000–10,000 rows per query), syncs `members.last_checkin_at` via a single aggregate `UPDATE`, and refreshes `gym_hourly_stats` in a single pass.

---

## 3. AI Tools Used

- **Antigravity (Google DeepMind Agentic Coding Assistant)**: Used end-to-end across system scaffolding, SQL schema & index design (`001_initial.sql`, `002_indexes.sql`, `003_materialized_views.sql`), batch seed generator (`seed.js`), Express routes, WebSocket server, anomaly evaluation services, React dark-theme dashboard components, Jest/Supertest unit & integration tests, and Playwright E2E test scaffolding.

---

## 4. Query Benchmarks

Benchmark SQL definitions are in [`benchmarks/queries.sql`](benchmarks/queries.sql) and live `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)` screenshots captured against the seeded 90-day dataset (5,000 members, 270,617 check-ins, 5,954 payments) are saved in `benchmarks/screenshots/`:

| # | Query Name | Target | Measured Time | Plan / Index Used | Screenshot |
|---|---|---|---|---|---|
| Q1 | Live Occupancy — Single Gym | `< 0.5ms` | **0.075 ms** | Index Only Scan (`idx_checkins_live_occupancy`, 0 heap fetches) | [Q1_live_occupancy.png](benchmarks/screenshots/Q1_live_occupancy.png) |
| Q2 | Today's Revenue — Single Gym | `< 0.8ms` | **0.057 ms** | Index Only Scan (`idx_payments_gym_date`, 0 heap fetches) | [Q2_today_revenue.png](benchmarks/screenshots/Q2_today_revenue.png) |
| Q3 | Churn Risk Members (45+ days) | `< 1.0ms` | **0.105 ms** | Index Only Scan (`idx_members_churn_risk`, 0 heap fetches) | [Q3_churn_risk.png](benchmarks/screenshots/Q3_churn_risk.png) |
| Q4 | Peak Hour Heatmap (7d) | `< 0.3ms` | **0.068 ms** | Bitmap Index Scan (`idx_gym_hourly_stats_pk`) | [Q4_peak_heatmap.png](benchmarks/screenshots/Q4_peak_heatmap.png) |
| Q5 | Cross-Gym Revenue Comparison (30d) | `< 2.0ms` | **0.329 ms** | Index Only Scan (`idx_payments_date`, 0 heap fetches) | [Q5_cross_gym_revenue.png](benchmarks/screenshots/Q5_cross_gym_revenue.png) |
| Q6 | Active Anomalies — All Gyms | `< 0.3ms` | **0.024 ms** | Single-page scan / `idx_anomalies_active_global` | [Q6_active_anomalies.png](benchmarks/screenshots/Q6_active_anomalies.png) |

---

## 5. Known Limitations

- **Docker Desktop Cold Start Verification**: `docker-compose.yml` is configured per spec for zero-step cold start, but Docker Desktop was not installed on the local build machine; full PostgreSQL 18 migrations, seeding, query benchmarks, backend, and frontend were executed directly against local PostgreSQL 18 instead.
- **Self-Contained Test Suites**: Backend integration tests (`backend/tests/integration/api.test.js`) mock `db/pool.js` and Playwright E2E tests (`frontend/tests/livepulse.spec.js`) run against `frontend/tests/mockServer.cjs` so that `cd backend && npm test` and `cd frontend && npx playwright test` pass out-of-the-box without requiring a running PostgreSQL instance.
- **Zero Check-ins Operating Hours Window**: Per the PRD, `zero_checkins` triggers only during a gym's IST operating hours (`opens_at`–`closes_at` clamped to `06:00–22:00`). Outside operating hours (after 21:00 IST for Velachery), `zero_checkins` remains inactive until morning opening.
