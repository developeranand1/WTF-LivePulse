import React from 'react';
import { Users, IndianRupee, AlertTriangle } from 'lucide-react';
import { useLivePulse } from '../store/LivePulseContext';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { ActivityFeed } from '../components/ActivityFeed';

function getCapacityTheme(pct) {
  if (pct > 85) return { text: 'text-red', bg: 'bg-red', badge: 'badge-red', label: 'HIGH LOAD' };
  if (pct >= 60) return { text: 'text-yellow', bg: 'bg-yellow', badge: 'badge-yellow', label: 'MODERATE' };
  return { text: 'text-green', bg: 'bg-green', badge: 'badge-green', label: 'HEALTHY' };
}

export function Dashboard() {
  const {
    gyms,
    selectedGym,
    setSelectedGymId,
    anomalies,
    wsConnected,
    loadingGyms,
    globalError,
  } = useLivePulse();

  if (loadingGyms) {
    return (
      <div>
        <div className="grid-kpi-row">
          <div className="skeleton" style={{ height: 148 }} />
          <div className="skeleton" style={{ height: 148 }} />
          <div className="skeleton" style={{ height: 148 }} />
        </div>
        <div className="grid-dashboard">
          <div className="skeleton" style={{ height: 420 }} />
          <div className="skeleton" style={{ height: 420 }} />
        </div>
      </div>
    );
  }

  if (globalError) {
    return <div className="error-banner">{globalError}</div>;
  }

  if (!selectedGym) {
    return <div className="card">No gym locations available.</div>;
  }

  const occupancy = Number(selectedGym.current_occupancy || 0);
  const capacity = Number(selectedGym.capacity || 1);
  const pct = Math.round((occupancy / capacity) * 100);
  const theme = getCapacityTheme(pct);
  const todayRev = Number(selectedGym.today_revenue || 0);

  const gymAnomalies = anomalies.filter(
    (a) => a.gym_id === selectedGym.id && !a.resolved && !a.dismissed
  );

  const rankedGyms = [...gyms].sort((a, b) => {
    const pctA = a.capacity > 0 ? a.current_occupancy / a.capacity : 0;
    const pctB = b.capacity > 0 ? b.current_occupancy / b.capacity : 0;
    return pctB - pctA;
  });

  return (
    <div>
      <div className="grid-kpi-row">
        <div className="card" data-testid="live-occupancy-card">
          <div className="card-header">
            <h2 className="card-title">Live Occupancy — {selectedGym.name.replace('WTF Gyms — ', '')}</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                className={`dot ${wsConnected ? 'dot-live' : 'dot-dead'}`}
                title={wsConnected ? 'Real-time WebSocket active' : 'WebSocket disconnected'}
                data-testid="occupancy-ws-dot"
              />
              <span className={`status-badge ${theme.badge}`}>{theme.label}</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: 14 }}>
            <span className={`kpi-value mono ${theme.text}`} data-testid="occupancy-count">
              <AnimatedNumber value={occupancy} />
            </span>
            <span className={`mono ${theme.text}`} style={{ fontSize: 22, fontWeight: 700 }} data-testid="occupancy-pct">
              {pct}%
            </span>
          </div>

          <div className="kpi-sub">
            <Users size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
            {occupancy} / {capacity} capacity • {selectedGym.city}
          </div>

          <div className="progress-track">
            <div
              className={`progress-fill ${theme.bg}`}
              style={{ width: `${Math.min(100, pct)}%` }}
            />
          </div>
        </div>

        <div className="card" data-testid="live-revenue-card">
          <div className="card-header">
            <h2 className="card-title">Today&apos;s Revenue Ticker</h2>
            <IndianRupee size={16} color="#10B981" />
          </div>

          <div className="kpi-value mono text-green" data-testid="today-revenue-value">
            ₹<AnimatedNumber value={todayRev} />
          </div>

          <div className="kpi-sub">
            Collected today at {selectedGym.name.replace('WTF Gyms — ', '')}
          </div>
        </div>

        <div className="card" data-testid="gym-anomaly-card">
          <div className="card-header">
            <h2 className="card-title">Selected Gym Alerts</h2>
            <AlertTriangle size={16} color={gymAnomalies.length > 0 ? '#EF4444' : '#10B981'} />
          </div>

          <div className={`kpi-value mono ${gymAnomalies.length > 0 ? 'text-red' : 'text-green'}`}>
            {gymAnomalies.length}
          </div>

          <div className="kpi-sub">
            {gymAnomalies.length > 0
              ? gymAnomalies[0].message
              : `No active anomalies at ${selectedGym.name.replace('WTF Gyms — ', '')}`}
          </div>
        </div>
      </div>

      <div className="grid-dashboard">
        <div className="card" data-testid="all-gyms-matrix">
          <div className="card-header">
            <h2 className="card-title">All Locations — Live Capacity Ranking</h2>
            <span className="status-badge badge-muted">Click row to focus</span>
          </div>

          <table className="data-table">
            <thead>
              <tr>
                <th>Location</th>
                <th>City</th>
                <th>Occupancy</th>
                <th>Utilization</th>
                <th>Today Rev</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rankedGyms.map((g) => {
                const gPct = g.capacity > 0 ? Math.round((g.current_occupancy / g.capacity) * 100) : 0;
                const gTheme = getCapacityTheme(gPct);
                const isSelected = g.id === selectedGym.id;
                return (
                  <tr
                    key={g.id}
                    onClick={() => setSelectedGymId(g.id)}
                    style={{
                      cursor: 'pointer',
                      background: isSelected ? 'rgba(255, 59, 92, 0.08)' : undefined,
                    }}
                  >
                    <td style={{ fontWeight: isSelected ? 700 : 500 }}>
                      {g.name.replace('WTF Gyms — ', '')}
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>{g.city}</td>
                    <td className="mono">
                      {g.current_occupancy} / {g.capacity}
                    </td>
                    <td>
                      <span className={`mono ${gTheme.text}`} style={{ fontWeight: 700 }}>
                        {gPct}%
                      </span>
                    </td>
                    <td className="mono text-green">
                      ₹{Math.round(g.today_revenue || 0).toLocaleString('en-IN')}
                    </td>
                    <td>
                      <span className={`status-badge ${gTheme.badge}`}>{gTheme.label}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <ActivityFeed />
      </div>
    </div>
  );
}
