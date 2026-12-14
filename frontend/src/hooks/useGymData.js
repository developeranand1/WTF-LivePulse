import { useEffect, useState, useCallback } from 'react';

export function useGymData(gymId, dateRange = '30d') {
  const [liveData, setLiveData] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [crossGym, setCrossGym] = useState([]);
  const [loadingLive, setLoadingLive] = useState(false);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [error, setError] = useState(null);

  const fetchLive = useCallback(async () => {
    if (!gymId) return;
    try {
      setLoadingLive(true);
      setError(null);
      const res = await fetch(`/api/gyms/${gymId}/live`);
      if (!res.ok) throw new Error(`Failed to fetch live gym snapshot (${res.status})`);
      setLiveData(await res.json());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingLive(false);
    }
  }, [gymId]);

  const fetchAnalytics = useCallback(async () => {
    if (!gymId) return;
    try {
      setLoadingAnalytics(true);
      setError(null);
      const [anaRes, crossRes] = await Promise.all([
        fetch(`/api/gyms/${gymId}/analytics?dateRange=${dateRange}`),
        fetch('/api/analytics/cross-gym'),
      ]);
      if (!anaRes.ok) throw new Error(`Failed to fetch analytics (${anaRes.status})`);
      setAnalytics(await anaRes.json());
      if (crossRes.ok) {
        setCrossGym(await crossRes.json());
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingAnalytics(false);
    }
  }, [gymId, dateRange]);

  useEffect(() => {
    fetchLive();
  }, [fetchLive]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  return {
    liveData,
    analytics,
    crossGym,
    loadingLive,
    loadingAnalytics,
    error,
    refetchLive: fetchLive,
    refetchAnalytics: fetchAnalytics,
  };
}
