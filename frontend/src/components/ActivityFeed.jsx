import React, { useEffect, useRef } from 'react';
import { LogIn, LogOut, CreditCard } from 'lucide-react';
import { useLivePulse } from '../store/LivePulseContext';

function formatTime(iso) {
  if (!iso) return '--:--:--';
  const d = new Date(iso);
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function getBadgeProps(eventType) {
  if (eventType === 'CHECKIN_EVENT') {
    return { label: 'CHECK-IN', cls: 'badge-green', icon: <LogIn size={13} /> };
  }
  if (eventType === 'CHECKOUT_EVENT') {
    return { label: 'CHECK-OUT', cls: 'badge-yellow', icon: <LogOut size={13} /> };
  }
  return { label: 'PAYMENT', cls: 'badge-red', icon: <CreditCard size={13} /> };
}

export function ActivityFeed() {
  const { activityFeed } = useLivePulse();
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = 0;
    }
  }, [activityFeed.length, activityFeed[0]?.timestamp]);

  return (
    <div className="card" data-testid="activity-feed-card">
      <div className="card-header">
        <h2 className="card-title">Live Activity Feed (All Gyms — Last 20)</h2>
        <span className="status-badge badge-muted mono">{activityFeed.length} events</span>
      </div>

      {activityFeed.length === 0 ? (
        <div style={{ color: 'var(--text-secondary)', padding: '24px 0', textAlign: 'center' }}>
          No recent events yet. Start the simulator to stream live activity.
        </div>
      ) : (
        <div className="feed-list" ref={listRef} data-testid="activity-feed-list">
          {activityFeed.slice(0, 20).map((ev, idx) => {
            const badge = getBadgeProps(ev.event_type);
            const gymLabel = (ev.gym_name || '').replace('WTF Gyms — ', '') || 'Gym';
            return (
              <div className="feed-item" key={`${ev.timestamp}-${ev.member_name}-${idx}`}>
                <div className="feed-left">
                  <span className={`status-badge ${badge.cls}`} style={{ gap: 4 }}>
                    {badge.icon}
                    {badge.label}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="feed-member">{ev.member_name || 'Member'}</div>
                    <div className="feed-gym">
                      {gymLabel}
                      {ev.event_type === 'PAYMENT_EVENT' && ev.amount
                        ? ` • ₹${Number(ev.amount).toLocaleString('en-IN')} (${ev.plan_type || 'plan'})`
                        : ''}
                    </div>
                  </div>
                </div>
                <span className="feed-time mono">{formatTime(ev.timestamp)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
