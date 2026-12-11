import { useEffect, useState } from 'react';
import { api, errorMessage } from '../lib/api';

type InboxItem = { type: 'payment' | 'volunteer' | 'refund' | 'partner'; id: string; title: string; detail: string; created_at: string };

export function AdminInbox() {
  const [data, setData] = useState<{ counts: Record<string, number>; items: InboxItem[] } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<{ counts: Record<string, number>; items: InboxItem[] }>('/api/admin/inbox')
      .then(setData)
      .catch(loadError => setError(errorMessage(loadError)));
  }, []);
  if (error) return <div className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700" role="alert">{error}</div>;
  if (!data) return <div className="mt-5 card p-5 text-slate-500">Loading operational inbox...</div>;
  const targets: Record<InboxItem['type'], string> = {
    payment: 'attendees',
    volunteer: 'volunteers',
    refund: 'refunds',
    partner: 'partners'
  };
  return (
    <section className="admin-inbox mt-5">
      <div className="admin-inbox-counts">
        {Object.entries(data.counts).map(([key, count]) => (
          <div key={key}><b>{count}</b><span>{key === 'payments' ? 'Payment reviews' : key === 'volunteers' ? 'Volunteer reviews' : key === 'refunds' ? 'Refund requests' : key === 'partners' ? 'Partner inquiries' : 'Waitlist entries'}</span></div>
        ))}
      </div>
      <div className="card">
        {data.items.map(item => (
          <div key={`${item.type}-${item.id}`} className="flex flex-wrap items-center justify-between gap-3 border-b p-4 last:border-0">
            <div><b>{item.title}</b><p className="mt-1 text-sm text-slate-500">{item.detail} · {new Date(item.created_at).toLocaleString()}</p></div>
            <button type="button" className="btn btn-outline py-2" onClick={() => window.dispatchEvent(new CustomEvent('admin-navigate', { detail: targets[item.type] }))}>Review</button>
          </div>
        ))}
        {!data.items.length && <p className="p-5 text-sm text-slate-500">Nothing needs attention.</p>}
      </div>
    </section>
  );
}
