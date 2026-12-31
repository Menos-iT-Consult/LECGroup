import { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { api, errorMessage } from '../lib/api';

export function ReadinessAdmin() {
  const [result, setResult] = useState<{ production: boolean; ready: boolean; checks: Array<{ key: string; label: string; ready: boolean; detail: string }> } | null>(null);
  const [error, setError] = useState<string>('');
  useEffect(() => {
    api<typeof result>('/api/admin/readiness')
      .then(value => setResult(value))
      .catch(error => setError(errorMessage(error)));
  }, []);
  if (error) return <div className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700" role="alert">{error}</div>;
  if (!result) return <div className="mt-5 card p-5 text-slate-500">Checking deployment configuration...</div>;
  return (
    <section className="mt-5 grid gap-4">
      <div className={`rounded-xl p-4 text-sm font-bold ${result.ready ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>
        {result.ready ? 'Configured checks passed.' : 'Some launch requirements need attention.'}
        <span className="ml-2 font-normal">{result.production ? 'Production mode' : 'Non-production mode'} · Values and secrets are never displayed here.</span>
      </div>
      <div className="card divide-y">
        {result.checks.map(check => (
          <div key={check.key} className="flex items-center gap-3 p-4">
            {check.ready ? <CheckCircle2 className="shrink-0 text-emerald-600" size={19} /> : <X className="shrink-0 text-amber-600" size={19} />}
            <div><b>{check.label}</b><p className="text-sm text-slate-500">{check.detail}</p></div>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-500">This checks configuration presence, not successful delivery to external providers. Confirm payment, email, and SMS flows with production test accounts before launch.</p>
    </section>
  );
}

export function RefundAdmin() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const refresh = () => api<Array<Record<string, unknown>>>('/api/admin/refunds').then(setRows).catch(console.error);
  useEffect(() => { void refresh(); }, []);
  const update = async (id: unknown, status: string) => {
    await api(`/api/admin/refunds/${String(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    refresh();
  };
  return (
    <div className="mt-5 grid gap-3">
      {rows.map(row => (
        <div key={String(row.id)} className="card flex flex-col justify-between gap-4 p-4 md:flex-row md:items-center">
          <div><b>{String(row.full_name)}</b><div className="text-sm text-slate-500">{String(row.ticket_code)} • GHS {String(row.amount_paid_ghs)}</div><p className="mt-1 text-sm">{String(row.reason || 'No reason provided')}</p></div>
          <select className="input max-w-48" value={String(row.status)} onChange={event => update(row.id,event.target.value)}><option>NEW</option><option>APPROVED</option><option>REJECTED</option><option>COMPLETED</option></select>
        </div>
      ))}
    </div>
  );
}

export function PromoAdmin() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [discountType, setDiscountType] = useState<'PERCENTAGE' | 'AMOUNT'>('PERCENTAGE');
  const refresh = () => api<Array<Record<string, unknown>>>('/api/admin/promo-codes').then(setRows).catch(console.error);
  useEffect(() => { void refresh(); }, []);
  return (
    <div className="mt-5 grid gap-5">
      <form onSubmit={async event => {
        event.preventDefault();
        const target = event.currentTarget;
        const form = new FormData(target);
        await api('/api/admin/promo-codes', {
          method: 'POST',
          body: JSON.stringify({
            code: String(form.get('code') || ''),
            discount_type: discountType,
            discount_value: Number(form.get('discount_value') || 0),
            valid_until: String(form.get('valid_until') || '') || null,
            active: true
          })
        });
        target.reset();
        refresh();
      }} className="card grid gap-3 p-5 md:grid-cols-2">
        <input className="input" name="code" placeholder="Promo code" required />
        <input className="input" name="valid_until" type="datetime-local" />
        <select className="input" value={discountType} onChange={event => setDiscountType(event.target.value as 'PERCENTAGE' | 'AMOUNT')}>
          <option value="PERCENTAGE">Percentage</option>
          <option value="AMOUNT">Fixed amount (GHS)</option>
        </select>
        <input className="input" name="discount_value" type="number" min="0.01" max={discountType === 'PERCENTAGE' ? 100 : undefined} step={discountType === 'PERCENTAGE' ? '0.01' : '0.01'} placeholder={discountType === 'PERCENTAGE' ? 'Discount percentage' : 'Discount amount GHS'} required />
        <button className="btn btn-primary md:col-span-2">Create Promo Code</button>
      </form>
      <div className="card">{rows.map(row => <div key={String(row.id)} className="flex items-center justify-between border-b p-4 last:border-0"><b>{String(row.code)}</b><span className="text-sm text-slate-500">{row.discount_type === 'AMOUNT' ? `GHS ${String(row.discount_amount)} off` : `${String(row.discount_percent)}% off`}</span></div>)}</div>
    </div>
  );
}
