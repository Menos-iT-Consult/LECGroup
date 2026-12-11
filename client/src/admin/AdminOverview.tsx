import { Landmark, Ticket, UserCheck, Users } from 'lucide-react';
import type { DashboardStats } from '../types';

export function AdminOverview({ stats }: { stats: DashboardStats | null }) {
  const cards = [
    { Icon: Users, label: 'Total registered', value: stats ? String(stats.total) : '—', tone: 'forest' },
    { Icon: Landmark, label: 'Paid revenue', value: stats ? `GHS ${Number(stats.revenue).toLocaleString()}` : '—', tone: 'gold' },
    { Icon: Ticket, label: 'Pending verification', value: stats ? String(stats.pending) : '—', tone: 'orange' },
    { Icon: UserCheck, label: 'Checked in', value: stats ? String(stats.checked_in) : '—', tone: 'blue' }
  ];
  return (
    <div className="admin-overview">
      <div className="admin-overview-intro">
        <div>
          <p className="admin-overview-kicker">Welcome back</p>
          <h3>Your event at a glance</h3>
          <p>Monitor registrations, payment reviews, and program capacity from one place.</p>
        </div>
        <span className="admin-overview-live"><span /> Live dashboard</span>
      </div>
      <div className="admin-metrics">
        {cards.map(({ Icon, label, value, tone }) => (
          <div key={label} className="admin-metric-card">
            <span className={`admin-metric-icon ${tone}`}><Icon size={19} /></span>
            <div><p>{label}</p><strong>{value}</strong></div>
          </div>
        ))}
      </div>
      {stats && (
        <div className="admin-overview-grid">
          <section className="card admin-overview-chart">
            <div className="admin-overview-card-heading">
              <div><p>REGISTRATION TREND</p><h3>Last 14 days</h3></div>
              <span>{stats.daily?.reduce((total, day) => total + day.count, 0) || 0} registrations</span>
            </div>
            {stats.daily?.length ? (
              <div className="admin-overview-bars">
                {stats.daily.map(day => {
                  const maxCount = Math.max(1, ...stats.daily!.map(item => item.count));
                  const height = day.count ? Math.max(8, day.count / maxCount * 100) : 4;
                  return (
                    <div key={day.date} className="admin-overview-bar" title={`${day.count} registrations`}>
                      <span style={{ height: `${height}%` }} />
                      <small>{new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 1)}</small>
                    </div>
                  );
                })}
              </div>
            ) : <p className="admin-overview-empty">Registration activity will appear here.</p>}
          </section>
          <section className="card admin-overview-programs">
            <div className="admin-overview-card-heading">
              <div><p>PROGRAM HEALTH</p><h3>Capacity overview</h3></div>
            </div>
            <div className="admin-overview-program-list">
              {(stats.programs || []).map(program => {
                const fill = program.capacity ? Math.min(100, program.total / program.capacity * 100) : 0;
                return (
                  <div key={program.title}>
                    <div><b>{program.title}</b><span>{program.total}/{program.capacity}</span></div>
                    <div className="admin-overview-progress"><span style={{ width: `${fill}%` }} /></div>
                    <small>GHS {Number(program.paid_revenue).toLocaleString()} paid · {program.checked_in} checked in</small>
                  </div>
                );
              })}
              {!stats.programs?.length && <p className="admin-overview-empty">Create a program to see its capacity.</p>}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
