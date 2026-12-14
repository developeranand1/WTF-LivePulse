import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { useWebSocket } from '../hooks/useWebSocket';

const LivePulseContext = createContext(null);

export function LivePulseProvider({ children }) {
  const [gyms, setGyms] = useState([]);
  const [selectedGymId, setSelectedGymId] = useState(null);
  const [activityFeed, setActivityFeed] = useState([]);
  const [anomalies, setAnomalies] = useState([]);
  const [simulator, setSimulator] = useState({ status: 'paused', speed: 1 });
  const [toasts, setToasts] = useState([]);
  const [badgeFlash, setBadgeFlash] = useState(false);
  const [loadingGyms, setLoadingGyms] = useState(true);
  const [globalError, setGlobalError] = useState(null);

  const pushToast = useCallback((toast) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6000);
  }, []);

  const fetchInitialData = useCallback(async () => {
    try {
      setLoadingGyms(true);
      setGlobalError(null);
      const [gymsRes, feedRes, anomRes, simRes] = await Promise.all([
        fetch('/api/gyms'),
        fetch('/api/analytics/feed?limit=20'),
        fetch('/api/anomalies?include_resolved=true'),
        fetch('/api/simulator/status'),
      ]);

      if (!gymsRes.ok) throw new Error(`Failed to fetch gyms (${gymsRes.status})`);
      const gymsData = await gymsRes.json();
      setGyms(gymsData);
      if (gymsData.length > 0) {
        setSelectedGymId((prev) => prev || gymsData[0].id);
      }

      if (feedRes.ok) {
        setActivityFeed(await feedRes.json());
      }
      if (anomRes.ok) {
        setAnomalies(await anomRes.json());
      }
      if (simRes.ok) {
        setSimulator(await simRes.json());
      }
    } catch (err) {
      setGlobalError(err.message || 'Failed to load dashboard data');
    } finally {
      setLoadingGyms(false);
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  const handleWsMessage = useCallback(
    (msg) => {
      if (!msg || !msg.type) return;

      if (msg.type === 'CHECKIN_EVENT' || msg.type === 'CHECKOUT_EVENT') {
        setGyms((prev) =>
          prev.map((g) =>
            g.id === msg.gym_id
              ? { ...g, current_occupancy: msg.current_occupancy }
              : g
          )
        );
        setActivityFeed((prev) =>
          [
            {
              event_type: msg.type,
              member_name: msg.member_name,
              gym_name: msg.gym_name || '',
              gym_id: msg.gym_id,
              timestamp: msg.timestamp || new Date().toISOString(),
            },
            ...prev,
          ].slice(0, 20)
        );
      } else if (msg.type === 'PAYMENT_EVENT') {
        setGyms((prev) =>
          prev.map((g) =>
            g.id === msg.gym_id ? { ...g, today_revenue: msg.today_total } : g
          )
        );
        setActivityFeed((prev) =>
          [
            {
              event_type: 'PAYMENT_EVENT',
              member_name: msg.member_name,
              gym_name: msg.gym_name || '',
              gym_id: msg.gym_id,
              amount: msg.amount,
              plan_type: msg.plan_type,
              timestamp: msg.timestamp || new Date().toISOString(),
            },
            ...prev,
          ].slice(0, 20)
        );
      } else if (msg.type === 'ANOMALY_DETECTED') {
        const newAnom = {
          id: msg.anomaly_id,
          gym_id: msg.gym_id,
          gym_name: msg.gym_name,
          type: msg.anomaly_type,
          severity: msg.severity,
          message: msg.message,
          resolved: false,
          dismissed: false,
          detected_at: msg.detected_at || new Date().toISOString(),
          resolved_at: null,
        };
        setAnomalies((prev) => {
          if (prev.some((a) => a.id === newAnom.id)) return prev;
          return [newAnom, ...prev];
        });
        setBadgeFlash(true);
        setTimeout(() => setBadgeFlash(false), 1500);
        pushToast({
          title: `${msg.severity?.toUpperCase()}: ${msg.gym_name}`,
          message: msg.message,
          severity: msg.severity,
        });
      } else if (msg.type === 'ANOMALY_RESOLVED') {
        setAnomalies((prev) =>
          prev.map((a) =>
            a.id === msg.anomaly_id
              ? { ...a, resolved: true, resolved_at: msg.resolved_at || new Date().toISOString() }
              : a
          )
        );
      }
    },
    [pushToast]
  );

  const { connected: wsConnected, error: wsError } = useWebSocket(handleWsMessage);

  const activeAnomalyCount = anomalies.filter((a) => !a.resolved && !a.dismissed).length;
  const totalOccupancy = gyms.reduce((sum, g) => sum + Number(g.current_occupancy || 0), 0);
  const totalTodayRevenue = gyms.reduce((sum, g) => sum + Number(g.today_revenue || 0), 0);
  const selectedGym = gyms.find((g) => g.id === selectedGymId) || gyms[0] || null;

  return (
    <LivePulseContext.Provider
      value={{
        gyms,
        setGyms,
        selectedGym,
        selectedGymId: selectedGym?.id || null,
        setSelectedGymId,
        activityFeed,
        anomalies,
        setAnomalies,
        activeAnomalyCount,
        totalOccupancy,
        totalTodayRevenue,
        simulator,
        setSimulator,
        wsConnected,
        wsError,
        loadingGyms,
        globalError,
        toasts,
        badgeFlash,
        refreshData: fetchInitialData,
      }}
    >
      {children}
    </LivePulseContext.Provider>
  );
}

export function useLivePulse() {
  const ctx = useContext(LivePulseContext);
  if (!ctx) throw new Error('useLivePulse must be used within LivePulseProvider');
  return ctx;
}
