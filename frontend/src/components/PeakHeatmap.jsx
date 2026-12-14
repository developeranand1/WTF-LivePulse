import React from 'react';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS = Array.from({ length: 18 }, (_, i) => i + 5); // 05:00 to 22:00

export function PeakHeatmap({ data = [] }) {
  const lookup = new Map();
  let maxCount = 1;

  for (const row of data) {
    const key = `${row.day_of_week}-${row.hour_of_day}`;
    const count = Number(row.checkin_count || 0);
    lookup.set(key, count);
    if (count > maxCount) maxCount = count;
  }

  function getCellColor(count) {
    if (!count) return 'rgba(255, 255, 255, 0.04)';
    const intensity = Math.max(0.15, count / maxCount);
    return `rgba(255, 59, 92, ${intensity.toFixed(2)})`;
  }

  return (
    <div>
      <div className="heatmap-grid" style={{ marginBottom: 6 }}>
        <div />
        {HOURS.map((h) => (
          <div
            key={h}
            className="mono"
            style={{ fontSize: 10, color: 'var(--text-secondary)', textAlign: 'center' }}
          >
            {String(h).padStart(2, '0')}
          </div>
        ))}
      </div>

      {DAYS.map((dayLabel, dow) => (
        <div key={dayLabel} className="heatmap-grid" style={{ marginBottom: 3 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)' }}>
            {dayLabel}
          </div>
          {HOURS.map((h) => {
            const count = lookup.get(`${dow}-${h}`) || 0;
            return (
              <div
                key={h}
                className="heatmap-cell mono"
                style={{ backgroundColor: getCellColor(count) }}
                title={`${dayLabel} ${String(h).padStart(2, '0')}:00 — ${count} check-ins`}
              >
                {count > 0 ? count : ''}
              </div>
            );
          })}
        </div>
      ))}

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontSize: 11, color: 'var(--text-secondary)' }}>
        <span>Source: gym_hourly_stats materialized view (last 7 days)</span>
        <span>Peak hours: 07:00–09:59 & 17:00–20:59</span>
      </div>
    </div>
  );
}
