import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import { useLivePulse } from '../store/LivePulseContext';
import { useGymData } from '../hooks/useGymData';
import { PeakHeatmap } from '../components/PeakHeatmap';

const DONUT_COLORS = ['#38BDF8', '#FF3B5C'];

export function Analytics() {
  const { selectedGym } = useLivePulse();
  const [dateRange, setDateRange] = useState('30d');
  const { analytics, crossGym, loadingAnalytics, error } = useGymData(selectedGym?.id, dateRange);

  if (error) {
    return <div className="error-banner">{error}</div>;
  }

  if (loadingAnalytics || !analytics) {
    return (
      <div className="grid-analytics">
        <div className="skeleton" style={{ height: 320 }} />
        <div className="skeleton" style={{ height: 320 }} />
        <div className="skeleton" style={{ height: 320 }} />
        <div className="skeleton" style={{ height: 320 }} />
      </div>
    );
  }

  const ratioData = [
    { name: 'New Joiners', value: analytics.new_vs_renewal?.new_count || 0 },
    { name: 'Renewals', value: analytics.new_vs_renewal?.renewal_count || 0 },
  ];

  const crossChartData = crossGym.map((g) => ({
    name: g.gym_name.replace('WTF Gyms — ', ''),
    revenue: Math.round(g.total_revenue),
  }));

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 18 }}>
            Analytics Engine — {selectedGym?.name}
          </h1>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Indexed PostgreSQL queries + Materialized View (gym_hourly_stats)
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          {['7d', '30d', '90d'].map((range) => (
            <button
              key={range}
              type="button"
              className={`btn ${dateRange === range ? 'btn-active-speed' : ''}`}
              onClick={() => setDateRange(range)}
              data-testid={`date-range-${range}`}
            >
              Last {range.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="grid-analytics">
        <div className="card" data-testid="heatmap-card">
          <div className="card-header">
            <h2 className="card-title">7-Day Peak Hours Heatmap</h2>
            <span className="status-badge badge-muted">A-01</span>
          </div>
          <PeakHeatmap data={analytics.peak_hours_heatmap} />
        </div>

        <div className="card" data-testid="revenue-plan-card">
          <div className="card-header">
            <h2 className="card-title">Revenue by Plan Type ({dateRange.toUpperCase()})</h2>
            <span className="status-badge badge-muted">A-02</span>
          </div>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <BarChart data={analytics.revenue_by_plan}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2A2A45" />
                <XAxis dataKey="plan_type" stroke="#94A3B8" />
                <YAxis stroke="#94A3B8" />
                <Tooltip
                  contentStyle={{ backgroundColor: '#131326', border: '1px solid #2A2A45', color: '#E2E8F0' }}
                  formatter={(v) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Revenue']}
                />
                <Bar dataKey="revenue" fill="#FF3B5C" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card" data-testid="new-vs-renewal-card">
          <div className="card-header">
            <h2 className="card-title">New vs Renewal Ratio ({dateRange.toUpperCase()})</h2>
            <span className="status-badge badge-muted">A-04</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', height: 240 }}>
            <div style={{ width: '60%', height: '100%' }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={ratioData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                  >
                    {ratioData.map((_, index) => (
                      <Cell key={index} fill={DONUT_COLORS[index % DONUT_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: '#131326', border: '1px solid #2A2A45', color: '#E2E8F0' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div style={{ width: '40%', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>New Joiners</div>
                <div className="mono" style={{ fontSize: 22, fontWeight: 700, color: '#38BDF8' }}>
                  {analytics.new_vs_renewal?.new_pct || 0}% ({analytics.new_vs_renewal?.new_count || 0})
                </div>
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Renewals</div>
                <div className="mono" style={{ fontSize: 22, fontWeight: 700, color: '#FF3B5C' }}>
                  {analytics.new_vs_renewal?.renewal_pct || 0}% ({analytics.new_vs_renewal?.renewal_count || 0})
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="card" data-testid="cross-gym-revenue-card">
          <div className="card-header">
            <h2 className="card-title">Cross-Gym Revenue Ranking (Last 30 Days)</h2>
            <span className="status-badge badge-muted">A-05</span>
          </div>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <BarChart data={crossChartData} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2A2A45" />
                <XAxis type="number" stroke="#94A3B8" />
                <YAxis type="category" dataKey="name" stroke="#94A3B8" width={110} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#131326', border: '1px solid #2A2A45', color: '#E2E8F0' }}
                  formatter={(v) => [`₹${Number(v).toLocaleString('en-IN')}`, '30d Revenue']}
                />
                <Bar dataKey="revenue" fill="#10B981" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 20 }} data-testid="churn-risk-card">
        <div className="card-header">
          <h2 className="card-title">Churn Risk Members (45+ Days Inactive — Partial Index)</h2>
          <span className="status-badge badge-red">
            {analytics.churn_risk_members?.length || 0} At Risk
          </span>
        </div>

        {analytics.churn_risk_members?.length === 0 ? (
          <div style={{ color: 'var(--text-secondary)', padding: '16px 0' }}>
            No active members inactive for 45+ days at this location.
          </div>
        ) : (
          <div style={{ maxHeight: 300, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Member Name</th>
                  <th>Plan</th>
                  <th>Last Check-in</th>
                  <th>Days Inactive</th>
                  <th>Risk Level</th>
                </tr>
              </thead>
              <tbody>
                {analytics.churn_risk_members.map((m) => (
                  <tr key={m.id}>
                    <td style={{ fontWeight: 600 }}>{m.name}</td>
                    <td style={{ textTransform: 'capitalize' }}>{m.plan_type}</td>
                    <td className="mono">
                      {m.last_checkin_at ? new Date(m.last_checkin_at).toLocaleDateString('en-IN') : 'Never'}
                    </td>
                    <td className="mono">{m.days_inactive}d</td>
                    <td>
                      <span className={`status-badge ${m.risk_level === 'CRITICAL' ? 'badge-red' : 'badge-yellow'}`}>
                        {m.risk_level}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
