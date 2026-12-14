import React, { useState } from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';
import { useLivePulse } from '../store/LivePulseContext';

const SPEEDS = [1, 5, 10];

export function SimulatorPanel() {
  const { simulator, setSimulator, refreshData } = useLivePulse();
  const [busy, setBusy] = useState(false);
  const [simError, setSimError] = useState(null);

  const isRunning = simulator.status === 'running';

  async function handleToggle() {
    try {
      setBusy(true);
      setSimError(null);
      if (isRunning) {
        const res = await fetch('/api/simulator/stop', { method: 'POST' });
        if (!res.ok) throw new Error('Failed to pause simulator');
        const data = await res.json();
        setSimulator((prev) => ({ ...prev, status: data.status }));
      } else {
        const res = await fetch('/api/simulator/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ speed: simulator.speed || 1 }),
        });
        if (!res.ok) throw new Error('Failed to start simulator');
        const data = await res.json();
        setSimulator(data);
      }
    } catch (err) {
      setSimError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSpeed(speed) {
    try {
      setSimError(null);
      setSimulator((prev) => ({ ...prev, speed }));
      if (isRunning) {
        const res = await fetch('/api/simulator/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ speed }),
        });
        if (!res.ok) throw new Error('Failed to update speed');
        setSimulator(await res.json());
      }
    } catch (err) {
      setSimError(err.message);
    }
  }

  async function handleReset() {
    try {
      setBusy(true);
      setSimError(null);
      const res = await fetch('/api/simulator/reset', { method: 'POST' });
      if (!res.ok) throw new Error('Failed to reset simulator');
      setSimulator((prev) => ({ ...prev, status: 'paused' }));
      await refreshData();
    } catch (err) {
      setSimError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sim-panel" data-testid="simulator-panel" title={simError || 'Live Data Simulator'}>
      <span className="sim-label">Simulator</span>
      <button
        type="button"
        className={`btn ${isRunning ? '' : 'btn-accent'}`}
        onClick={handleToggle}
        disabled={busy}
        data-testid="sim-toggle-btn"
      >
        {isRunning ? <Pause size={14} /> : <Play size={14} />}
        {isRunning ? 'Pause' : 'Start'}
      </button>

      {SPEEDS.map((s) => (
        <button
          key={s}
          type="button"
          className={`btn ${simulator.speed === s ? 'btn-active-speed' : ''}`}
          onClick={() => handleSpeed(s)}
          disabled={busy}
          data-testid={`sim-speed-${s}x`}
        >
          {s}x
        </button>
      ))}

      <button
        type="button"
        className="btn"
        onClick={handleReset}
        disabled={busy}
        title="Reset live open check-ins"
        data-testid="sim-reset-btn"
      >
        <RotateCcw size={14} />
        Reset
      </button>

      {simError && <span className="text-red" style={{ fontSize: 11 }}>{simError}</span>}
    </div>
  );
}
