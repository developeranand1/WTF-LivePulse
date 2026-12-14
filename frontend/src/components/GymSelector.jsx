import React from 'react';
import { BarChart3, AlertTriangle, Radio } from 'lucide-react';
import { useLivePulse } from '../store/LivePulseContext';

function getOccupancyDotClass(occ, cap) {
  const pct = cap > 0 ? (occ / cap) * 100 : 0;
  if (pct > 85) return 'bg-red';
  if (pct >= 60) return 'bg-yellow';
  return 'bg-green';
}

export function GymSelector({ activePage, onChangePage }) {
  const { gyms, selectedGymId, setSelectedGymId, activeAnomalyCount, badgeFlash } = useLivePulse();

  return (
    <nav className="nav-bar">
      <div className="page-tabs">
        <button
          type="button"
          className={`page-tab ${activePage === 'dashboard' ? 'active' : ''}`}
          onClick={() => onChangePage('dashboard')}
          data-testid="nav-dashboard"
        >
          <Radio size={15} />
          Live Operations
        </button>

        <button
          type="button"
          className={`page-tab ${activePage === 'analytics' ? 'active' : ''}`}
          onClick={() => onChangePage('analytics')}
          data-testid="nav-analytics"
        >
          <BarChart3 size={15} />
          Analytics Engine
        </button>

        <button
          type="button"
          className={`page-tab ${activePage === 'anomalies' ? 'active' : ''}`}
          onClick={() => onChangePage('anomalies')}
          data-testid="nav-anomalies"
        >
          <AlertTriangle size={15} />
          Anomaly Log
          <span
            className={`badge-count ${badgeFlash ? 'badge-flash' : ''}`}
            data-testid="anomaly-badge-count"
          >
            {activeAnomalyCount}
          </span>
        </button>
      </div>

      <div className="gym-selector-bar">
        <div className="gym-tabs-scroll" role="tablist" aria-label="Gym locations">
          {gyms.map((g) => {
            const shortName = g.name.replace('WTF Gyms — ', '');
            return (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={g.id === selectedGymId}
                className={`gym-tab-pill ${g.id === selectedGymId ? 'active' : ''}`}
                onClick={() => setSelectedGymId(g.id)}
              >
                <span className={`dot ${getOccupancyDotClass(g.current_occupancy, g.capacity)}`} style={{ width: 7, height: 7 }} />
                <span>{shortName}</span>
              </button>
            );
          })}
        </div>

        <select
          className="gym-select"
          aria-label="Select Gym Location"
          data-testid="gym-dropdown"
          value={selectedGymId || ''}
          onChange={(e) => setSelectedGymId(e.target.value)}
        >
          {gyms.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name} ({g.city})
            </option>
          ))}
        </select>
      </div>
    </nav>
  );
}
