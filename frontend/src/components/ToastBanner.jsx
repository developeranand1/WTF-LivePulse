import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useLivePulse } from '../store/LivePulseContext';

export function ToastBanner() {
  const { toasts } = useLivePulse();
  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div className="toast-card" key={t.id}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13 }}>
            <AlertTriangle size={15} color="#FF3B5C" />
            <span>{t.title}</span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            {t.message}
          </div>
        </div>
      ))}
    </div>
  );
}
