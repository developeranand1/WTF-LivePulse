import React, { useState } from 'react';
import { LivePulseProvider, useLivePulse } from './store/LivePulseContext';
import { SummaryBar } from './components/SummaryBar';
import { GymSelector } from './components/GymSelector';
import { ToastBanner } from './components/ToastBanner';
import { Dashboard } from './pages/Dashboard';
import { Analytics } from './pages/Analytics';
import { Anomalies } from './pages/Anomalies';

function LivePulseShell() {
  const [activePage, setActivePage] = useState('dashboard');
  const { wsError } = useLivePulse();

  return (
    <div className="app-shell">
      <SummaryBar />
      <GymSelector activePage={activePage} onChangePage={setActivePage} />

      <main className="main-content">
        {wsError && <div className="error-banner">{wsError}</div>}
        {activePage === 'dashboard' && <Dashboard />}
        {activePage === 'analytics' && <Analytics />}
        {activePage === 'anomalies' && <Anomalies />}
      </main>

      <ToastBanner />
    </div>
  );
}

export default function App() {
  return (
    <LivePulseProvider>
      <LivePulseShell />
    </LivePulseProvider>
  );
}
