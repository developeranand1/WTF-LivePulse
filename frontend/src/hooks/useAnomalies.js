import { useCallback, useState } from 'react';
import { useLivePulse } from '../store/LivePulseContext';

export function useAnomalies() {
  const { anomalies, setAnomalies } = useLivePulse();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const refreshAnomalies = useCallback(
    async ({ gymId = '', severity = '' } = {}) => {
      try {
        setLoading(true);
        setError(null);
        const params = new URLSearchParams({ include_resolved: 'true' });
        if (gymId) params.set('gym_id', gymId);
        if (severity) params.set('severity', severity);
        const res = await fetch(`/api/anomalies?${params.toString()}`);
        if (!res.ok) throw new Error(`Failed to load anomalies (${res.status})`);
        setAnomalies(await res.json());
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [setAnomalies]
  );

  const dismissAnomaly = useCallback(
    async (id) => {
      try {
        setError(null);
        const res = await fetch(`/api/anomalies/${id}/dismiss`, {
          method: 'PATCH',
        });
        const body = await res.json();
        if (!res.ok) {
          throw new Error(body.error || `Dismiss failed (${res.status})`);
        }
        setAnomalies((prev) =>
          prev.map((a) => (a.id === id ? { ...a, dismissed: true } : a))
        );
        return true;
      } catch (err) {
        setError(err.message);
        return false;
      }
    },
    [setAnomalies]
  );

  return {
    anomalies,
    loading,
    error,
    refreshAnomalies,
    dismissAnomaly,
  };
}
