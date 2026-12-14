import React from 'react';
import { Activity } from 'lucide-react';
import { useLivePulse } from '../store/LivePulseContext';
import { AnimatedNumber } from './AnimatedNumber';
import { SimulatorPanel } from './SimulatorPanel';

export function SummaryBar() {
  const { totalOccupancy, totalTodayRevenue, activeAnomalyCount, wsConnected } = useLivePulse();

  return (
    <header className="top-header">
      <div className="brand-block">
        <div className="brand-logo">WTF</div>
        <div>
          <div className="brand-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            WTF LIVEPULSE
            <Activity size={16} color="#FF3B5C" />
          </div>
          <div className="brand-subtitle">Multi-Gym Real-Time Operations Command</div>
        </div>
      </div>

      <div className="summary-metrics">
        <div className="summary-pill" data-testid="summary-total-occupancy">
          <span className="summary-pill-label">All-Gym Occupancy</span>
          <span className="summary-pill-value mono">
            <AnimatedNumber value={totalOccupancy} />
          </span>
        </div>

        <div className="summary-pill" data-testid="summary-total-revenue">
          <span className="summary-pill-label">Today Revenue (All)</span>
          <span className="summary-pill-value mono text-green">
            ₹<AnimatedNumber value={totalTodayRevenue} />
          </span>
        </div>

        <div className="summary-pill" data-testid="summary-active-anomalies">
          <span className="summary-pill-label">Active Anomalies</span>
          <span className={`summary-pill-value mono ${activeAnomalyCount > 0 ? 'text-red' : 'text-green'}`}>
            {activeAnomalyCount}
          </span>
        </div>

        <div className="live-indicator" data-testid="ws-status-indicator">
          <span className={`dot ${wsConnected ? 'dot-live' : 'dot-dead'}`} />
          <span>{wsConnected ? 'WS LIVE' : 'DISCONNECTED'}</span>
        </div>
      </div>

      <SimulatorPanel />
    </header>
  );
}
