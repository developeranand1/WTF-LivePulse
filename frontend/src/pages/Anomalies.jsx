import React, { useState } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { useLivePulse } from '../store/LivePulseContext';
import { useAnomalies } from '../hooks/useAnomalies';

export function Anomalies() {
  const { gyms } = useLivePulse();
  const { anomalies, error, refreshAnomalies, dismissAnomaly } = useAnomalies();
  const [filterGym, setFilterGym] = useState('');
  const [filterSeverity, setFilterSeverity] = useState('');
  const [confirmId, setConfirmId] = useState(null);

  const visibleAnomalies = anomalies.filter((a) => {
    if (filterGym && a.gym_id !== filterGym) return false;
    if (filterSeverity && a.severity !== filterSeverity) return false;
    return true;
  });

  async function handleConfirmDismiss(id) {
    const ok = await dismissAnomaly(id);
    if (ok) setConfirmId(null);
  }

  return (
    <div className="card" data-testid="anomalies-page">
      <div className="card-header" style={{ flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 18 }}>Automated Anomaly Detection Log</h1>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Evaluated every 30s • Resolved anomalies retained 24h before auto-archive
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <select
            className="gym-select"
            value={filterGym}
            onChange={(e) => setFilterGym(e.target.value)}
            aria-label="Filter anomalies by gym"
          >
            <option value="">All Gyms</option>
            {gyms.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name.replace('WTF Gyms — ', '')}
              </option>
            ))}
          </select>

          <select
            className="gym-select"
            value={filterSeverity}
            onChange={(e) => setFilterSeverity(e.target.value)}
            aria-label="Filter anomalies by severity"
          >
            <option value="">All Severities</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
          </select>

          <button
            type="button"
            className="btn"
            onClick={() => refreshAnomalies({ gymId: filterGym, severity: filterSeverity })}
          >
            Refresh
          </button>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <table className="data-table">
        <thead>
          <tr>
            <th>Gym Name</th>
            <th>Anomaly Type</th>
            <th>Severity</th>
            <th>Details</th>
            <th>Time Detected</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {visibleAnomalies.length === 0 ? (
            <tr>
              <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 28 }}>
                No active or recent anomalies matching your filter.
              </td>
            </tr>
          ) : (
            visibleAnomalies.map((a) => {
              const statusLabel = a.resolved
                ? 'Resolved'
                : a.dismissed
                ? 'Dismissed'
                : 'Active';
              const statusCls = a.resolved
                ? 'badge-green'
                : a.dismissed
                ? 'badge-muted'
                : 'badge-red';

              return (
                <tr key={a.id} data-testid={`anomaly-row-${a.type}`}>
                  <td style={{ fontWeight: 600 }}>{a.gym_name || 'Gym'}</td>
                  <td className="mono">{a.type}</td>
                  <td>
                    <span className={`status-badge ${a.severity === 'critical' ? 'badge-red' : 'badge-yellow'}`}>
                      {a.severity}
                    </span>
                  </td>
                  <td style={{ maxWidth: 380, color: 'var(--text-muted)' }}>{a.message}</td>
                  <td className="mono">
                    {a.detected_at ? new Date(a.detected_at).toLocaleString('en-IN') : '--'}
                  </td>
                  <td>
                    <span className={`status-badge ${statusCls}`}>{statusLabel}</span>
                  </td>
                  <td>
                    {a.resolved || a.dismissed ? (
                      <span style={{ color: 'var(--text-secondary)', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <CheckCircle2 size={14} /> Closed
                      </span>
                    ) : a.severity === 'critical' ? (
                      <span style={{ color: 'var(--red)', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <ShieldAlert size={14} /> Auto-resolve only
                      </span>
                    ) : confirmId === a.id ? (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-accent"
                          onClick={() => handleConfirmDismiss(a.id)}
                          data-testid={`confirm-dismiss-${a.id}`}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => setConfirmId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setConfirmId(a.id)}
                        data-testid={`dismiss-btn-${a.id}`}
                      >
                        Dismiss
                      </button>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
