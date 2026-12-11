import { useEffect, useState } from 'react';
import { api, errorMessage } from '../lib/api';

type Report = { registrations: number; revenue: number; volunteers: number; partners: number; refunds: number; programs: Array<{ title: string; registrations: number; revenue: number }> };

export function AdminReports() {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<Report>('/api/admin/reports').then(setReport).catch(loadError => setError(errorMessage(loadError)));
  }, []);
  if (error) return <div className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700" role="alert">{error}</div>;
  if (!report) return <div className="mt-5 card p-5 text-slate-500">Loading reports...</div>;
  return (
    <section className="mt-5 grid gap-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[['Registrations',report.registrations],['Paid revenue',`GHS ${report.revenue.toLocaleString()}`],['Volunteers',report.volunteers],['Partners',report.partners],['Refunds',report.refunds]].map(([label,value]) => (
          <div key={String(label)} className="card p-4"><p className="text-xs font-bold text-slate-500">{label}</p><b className="mt-2 block text-xl">{value}</b></div>
        ))}
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-4">Program</th><th>Registrations</th><th>Revenue</th></tr></thead><tbody>{report.programs.map(program => <tr key={program.title} className="border-t"><td className="p-4 font-bold">{program.title}</td><td>{program.registrations}</td><td>GHS {Number(program.revenue).toLocaleString()}</td></tr>)}</tbody></table>
      </div>
      <div className="flex flex-wrap gap-3">
        <a className="btn btn-outline" href="/api/admin/registrations/export" target="_blank" rel="noopener noreferrer">Export attendees CSV</a>
        <a className="btn btn-outline" href="/api/admin/volunteer-applications/export" target="_blank" rel="noopener noreferrer">Export volunteers CSV</a>
        <a className="btn btn-outline" href="/api/admin/waiting-list/export" target="_blank" rel="noopener noreferrer">Export waitlist CSV</a>
      </div>
    </section>
  );
}
