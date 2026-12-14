import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../lib/api';

export function RoleAdmin() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const refresh = () => api<Array<Record<string, unknown>>>('/api/admin/roles').then(setRows).catch(console.error);
  useEffect(() => { void refresh(); }, []);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    setError('');
    setNotice('');
    try {
      const result = await api<{ role: string; email_status?: string }>('/api/admin/roles', {
        method: 'POST',
        body: JSON.stringify({ email: String(form.get('email') || ''), role: String(form.get('role') || 'USHER') })
      });
      target.reset();
      refresh();
      setNotice(result.role !== 'SUPER_ADMIN'
        ? result.email_status === 'SENT'
          ? 'Password setup invitation sent by email.'
          : 'Role added, but the invitation email could not be sent.'
        : 'Admin role added.');
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    }
  };
  return (
    <div className="mt-5 grid gap-5">
      <p className="text-sm text-slate-600">Super administrators use the shared password. Program administrators, ushers, and finance users receive an email invitation to create their own password.</p>
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}
      {notice && <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{notice}</div>}
      <form onSubmit={submit} className="card grid gap-3 p-5 md:grid-cols-[1fr_240px_auto]"><input className="input" name="email" type="email" placeholder="Admin email" required /><select className="input" name="role"><option>SUPER_ADMIN</option><option>PROGRAM_ADMIN</option><option>USHER</option><option>FINANCE</option></select><button className="btn btn-primary">Add Role</button></form>
      <div className="card">{rows.map(row => <div key={String(row.id)} className="flex items-center justify-between border-b p-4 last:border-0"><span>{String(row.email)}</span><span className="badge bg-emerald-100 text-emerald-800">{String(row.role)}</span></div>)}</div>
    </div>
  );
}

export function AuditAdmin() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = async () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ limit: '100' });
    if (action) params.set('action', action);
    if (entityType) params.set('entity_type', entityType);
    if (from) params.set('from', new Date(from).toISOString());
    if (to) params.set('to', new Date(to).toISOString());
    try { setRows(await api<Array<Record<string, unknown>>>(`/api/admin/audit?${params}`)); }
    catch (loadError: unknown) { setError(errorMessage(loadError)); }
    finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); }, []);
  return (
    <section className="mt-5 grid gap-4">
      <div className="card grid gap-3 p-4 md:grid-cols-4">
        <input className="input" value={action} onChange={event => setAction(event.target.value)} placeholder="Action contains..." />
        <input className="input" value={entityType} onChange={event => setEntityType(event.target.value)} placeholder="Entity type" />
        <input className="input" type="date" value={from} onChange={event => setFrom(event.target.value)} />
        <input className="input" type="date" value={to} onChange={event => setTo(event.target.value)} />
        <button type="button" className="btn btn-primary md:col-span-4" onClick={() => void refresh()}>{loading ? 'Loading...' : 'Apply filters'}</button>
      </div>
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}
      <div className="card">{rows.map(row => <div key={String(row.id)} className="border-b p-4 last:border-0"><b>{String(row.action)}</b><div className="text-sm text-slate-500">{String(row.entity_type || '')} • {String(row.actor || 'System')} • {String(row.created_at)}</div>{row.details !== null && row.details !== undefined && <pre className="mt-2 overflow-x-auto text-xs text-slate-500">{JSON.stringify(row.details, null, 2)}</pre>}</div>)}</div>
      {!loading && !rows.length && <p className="text-sm text-slate-500">No audit activity matches these filters.</p>}
    </section>
  );
}
