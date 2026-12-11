import { useEffect, useState } from 'react';
import { api, errorMessage } from '../lib/api';

type NotificationLog = { id: string; recipient: string; subject?: string; purpose?: string; status: string; error?: string | null; created_at: string };

export function AdminNotifications() {
  const [logs, setLogs] = useState<{ emails: NotificationLog[]; sms: NotificationLog[] } | null>(null);
  const [error, setError] = useState('');
  const [retrying, setRetrying] = useState('');
  const refresh = () => api<{ emails: NotificationLog[]; sms: NotificationLog[] }>('/api/admin/notifications/logs').then(setLogs).catch(loadError => setError(errorMessage(loadError)));
  useEffect(() => { void refresh(); }, []);
  const retry = async (channel: 'email' | 'sms', id: string) => {
    setRetrying(`${channel}-${id}`);
    setError('');
    try {
      await api('/api/admin/notifications/retry', { method: 'POST', body: JSON.stringify({ channel, id }) });
      await refresh();
    } catch (retryError: unknown) {
      setError(errorMessage(retryError));
    } finally {
      setRetrying('');
    }
  };
  if (error) return <div className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700" role="alert">{error}</div>;
  if (!logs) return <div className="mt-5 card p-5 text-slate-500">Loading notification logs...</div>;
  const render = (channel: 'email' | 'sms', items: NotificationLog[]) => (
    <div className="card">
      {items.map(item => (
        <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-b p-4 last:border-0">
          <div><b>{item.recipient}</b><p className="text-sm text-slate-500">{item.subject || item.purpose || channel.toUpperCase()} · {new Date(item.created_at).toLocaleString()}</p>{item.error && <p className="mt-1 text-xs text-red-700">{item.error}</p>}</div>
          <div className="flex items-center gap-2"><span className={`badge ${item.status === 'SENT' ? 'bg-emerald-100 text-emerald-800' : item.status === 'FAILED' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>{item.status}</span>{item.status === 'FAILED' && <button type="button" className="btn btn-outline py-2" disabled={retrying === `${channel}-${item.id}`} onClick={() => void retry(channel, item.id)}>Retry</button>}</div>
        </div>
      ))}
      {!items.length && <p className="p-5 text-sm text-slate-500">No {channel} delivery logs.</p>}
    </div>
  );
  return (
    <section className="mt-5 grid gap-5">
      <div><h3 className="text-lg font-black">Email delivery</h3><div className="mt-3">{render('email', logs.emails)}</div></div>
      <div><h3 className="text-lg font-black">SMS delivery</h3><div className="mt-3">{render('sms', logs.sms)}</div></div>
    </section>
  );
}
