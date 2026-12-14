import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { FormQuestion, VolunteerApplication, WaitingListEntry } from '../types';
import { SubmissionAnswers } from './SubmissionAnswers';

export function PartnerAdmin({ formQuestions }: { formQuestions: FormQuestion[] }) {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const refresh = () => api<Array<Record<string, unknown>>>('/api/admin/partners').then(setRows).catch(console.error);
  useEffect(() => { void refresh(); }, []);
  const update = async (id: unknown, status: string) => {
    await api(`/api/admin/partners/${String(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    refresh();
  };
  return (
    <div className="mt-5 card overflow-x-auto">
      <table className="w-full text-left text-sm"><thead className="bg-slate-50"><tr><th className="p-4">Organization</th><th>Contact</th><th>Interest</th><th>Status</th><th /></tr></thead>
      <tbody>{rows.map(row => <tr key={String(row.id)} className="border-t"><td className="p-4"><b>{String(row.organization_name)}</b><div className="text-xs text-slate-500">{String(row.message || '')}</div><SubmissionAnswers value={row.custom_answers} questions={formQuestions} /></td><td>{String(row.contact_person)}<div className="text-xs">{String(row.email)} • {String(row.phone)}</div></td><td>{String(row.interest_type)}</td><td><span className="badge bg-slate-100">{String(row.status)}</span></td><td className="pr-4"><select className="input" value={String(row.status)} onChange={event => update(row.id,event.target.value)}><option>NEW</option><option>CONTACTED</option><option>CLOSED</option></select></td></tr>)}</tbody>
      </table>
    </div>
  );
}

export function WaitlistAdmin() {
  const [rows, setRows] = useState<WaitingListEntry[]>([]);
  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const refresh = () => {
    setLoading(true);
    api<WaitingListEntry[]>('/api/admin/waiting-list')
      .then(setRows)
      .catch(error => { setError(errorMessage(error)); })
      .finally(() => setLoading(false));
  };
  useEffect(() => { refresh(); }, []);
  const remove = async (entry: WaitingListEntry) => {
    if (!window.confirm(`Remove ${entry.full_name} from the ${entry.title} waitlist?`)) return;
    setError('');
    try {
      await api(`/api/admin/waiting-list/${entry.id}`, { method: 'DELETE' });
      refresh();
    } catch (error: unknown) {
      setError(errorMessage(error));
    }
  };
  return (
    <section className="mt-5 grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">{rows.length} people waiting for an available place.</p>
        <a className="btn btn-outline" href="/api/admin/waiting-list/export" target="_blank" rel="noopener noreferrer">Export CSV</a>
      </div>
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}
      {loading ? <div className="card p-5 text-slate-500">Loading waitlist...</div> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-4">Name</th><th>Program</th><th>Contact</th><th>Joined</th><th /></tr></thead>
            <tbody>{rows.map(entry => (
              <tr key={entry.id} className="border-t">
                <td className="p-4 font-bold">{entry.full_name}</td>
                <td>{entry.title}</td>
                <td>{entry.email}<div className="text-xs text-slate-500">{entry.phone}</div></td>
                <td>{new Date(entry.created_at).toLocaleDateString()}</td>
                <td className="pr-4"><button type="button" className="btn btn-outline py-2 text-red-700" onClick={() => void remove(entry)}>Remove</button></td>
              </tr>
            ))}</tbody>
          </table>
          {!rows.length && <p className="p-5 text-sm text-slate-500">No waitlist entries yet.</p>}
        </div>
      )}
    </section>
  );
}

export function VolunteerApplicationsAdmin({ formQuestions }: { formQuestions: FormQuestion[] }) {
  const [rows, setRows] = useState<VolunteerApplication[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<VolunteerApplication | null>(null);
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [volunteerPage, setVolunteerPage] = useState(1);

  const refresh = async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await api<VolunteerApplication[]>('/api/admin/volunteer-applications'));
    } catch (loadError: unknown) {
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void refresh(); }, []);
  useEffect(() => setVolunteerPage(1), [filter, search]);

  const update = async (application: VolunteerApplication, status: 'APPROVED' | 'DECLINED') => {
    setSavingId(application.id);
    setError('');
    setNotice('');
    try {
      await api(`/api/admin/volunteer-applications/${application.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          admin_notes: application.admin_notes || ''
        })
      });
      setNotice(status === 'APPROVED'
        ? `Application approved. Email and SMS sent to ${application.full_name}.`
        : `Application declined. Email and SMS sent to ${application.full_name}.`);
      await refresh();
    } catch (updateError: unknown) {
      setError(errorMessage(updateError));
    } finally {
      setSavingId(null);
    }
  };

  const verifyPayment = async (application: VolunteerApplication) => {
    setSavingId(application.id);
    setError('');
    setNotice('');
    try {
      await api(`/api/admin/volunteer-applications/${application.id}/verify-payment`, { method: 'PATCH' });
      setNotice(`Payment verified for ${application.full_name}.`);
      await refresh();
    } catch (verifyError: unknown) {
      setError(errorMessage(verifyError));
    } finally {
      setSavingId(null);
    }
  };

  const rejectPayment = async (application: VolunteerApplication) => {
    setSavingId(application.id);
    setError('');
    setNotice('');
    try {
      await api(`/api/admin/volunteer-applications/${application.id}/reject-payment`, { method: 'PATCH' });
      setNotice(`Payment could not be verified for ${application.full_name}; they may retry with a corrected transaction ID.`);
      await refresh();
    } catch (rejectError: unknown) {
      setError(errorMessage(rejectError));
    } finally {
      setSavingId(null);
    }
  };

  const bulkUpdate = async (status: 'APPROVED' | 'DECLINED') => {
    if (!selectedIds.length) return;
    setSavingId('bulk');
    setError('');
    setNotice('');
    try {
      await api('/api/admin/volunteer-applications/bulk', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedIds, status })
      });
      setNotice(`${selectedIds.length} application${selectedIds.length === 1 ? '' : 's'} updated.`);
      setSelectedIds([]);
      await refresh();
    } catch (bulkError: unknown) {
      setError(errorMessage(bulkError));
    } finally {
      setSavingId(null);
    }
  };

  const saveNotes = async (event: FormEvent<HTMLFormElement>, application: VolunteerApplication) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSavingId(application.id);
    setError('');
    try {
      await api(`/api/admin/volunteer-applications/${application.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: application.status,
          admin_notes: String(form.get('admin_notes') || '')
        })
      });
      setNotice('Admin notes saved.');
      await refresh();
    } catch (notesError: unknown) {
      setError(errorMessage(notesError));
    } finally {
      setSavingId(null);
    }
  };

  const visibleRows = rows.filter(application => {
    const matchesStatus = filter === 'ALL' || application.status === filter;
    const haystack = `${application.full_name} ${application.email} ${application.program_title}`.toLowerCase();
    return matchesStatus && haystack.includes(search.toLowerCase());
  });
  const volunteerPageSize = 10;
  const volunteerPageCount = Math.max(1, Math.ceil(visibleRows.length / volunteerPageSize));
  const pagedVolunteerRows = visibleRows.slice((volunteerPage - 1) * volunteerPageSize, volunteerPage * volunteerPageSize);
  const selectedUnpaid = rows.some(application =>
    selectedIds.includes(application.id) && !['FREE','PAID'].includes(application.payment_status || 'FREE')
  );
  const selectedPaymentPending = rows.some(application =>
    selectedIds.includes(application.id) && ['PENDING_API','PENDING_VERIFY'].includes(application.payment_status || '')
  );

  return (
    <section className="mt-5 grid gap-4">
      <p className="text-sm text-slate-600">{rows.length} volunteer application{rows.length === 1 ? '' : 's'} across all programs.</p>
      <div className="card flex flex-col gap-3 p-4 sm:flex-row">
        <input className="input" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, email or program" />
        <select className="input sm:max-w-52" value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="ALL">All statuses</option><option value="NEW">New</option><option value="REVIEWING">Reviewing</option><option value="APPROVED">Approved</option><option value="DECLINED">Declined</option>
        </select>
        <a className="btn btn-outline" href="/api/admin/volunteer-applications/export" target="_blank" rel="noopener noreferrer">Export CSV</a>
      </div>
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-100 p-3">
          <span className="mr-auto text-sm font-bold">{selectedIds.length} selected</span>
          <button type="button" className="btn btn-primary py-2" disabled={savingId === 'bulk' || selectedUnpaid} onClick={() => void bulkUpdate('APPROVED')}>Approve selected</button>
          <button type="button" className="btn btn-outline py-2 text-red-700" disabled={savingId === 'bulk' || selectedPaymentPending} onClick={() => void bulkUpdate('DECLINED')}>Decline selected</button>
        </div>
      )}
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}
      {notice && <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{notice}</div>}
      {loading ? <div className="card p-5 text-slate-500">Loading volunteer applications...</div> : visibleRows.length ? (
        pagedVolunteerRows.map(application => (
          <article key={`${application.id}-${application.status}`} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <input
              type="checkbox"
              aria-label={`Select ${application.full_name}`}
              checked={selectedIds.includes(application.id)}
              onChange={event => setSelectedIds(current => event.target.checked ? [...current, application.id] : current.filter(id => id !== application.id))}
            />
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="admin-overline">{application.program_title}</p>
                <button type="button" className="mt-1 text-left text-lg font-black text-emerald-950 hover:underline" onClick={() => setSelected(application)}>
                  {application.full_name}
                </button>
                <p className="text-xs text-slate-500">Tap name to view application details</p>
              </div>
            </header>
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge bg-slate-100 text-slate-700">{application.status}</span>
              <span className={`badge ${application.payment_status === 'PAID' || application.payment_status === 'FREE' || !application.payment_status ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                {application.payment_status === 'PAID'
                  ? `PAID · GHS ${Number(application.amount_paid_ghs || 0).toFixed(2)}`
                  : application.payment_status && application.payment_status !== 'FREE'
                    ? `${application.payment_status} · GHS ${Number(application.amount_due_ghs || 0).toFixed(2)}`
                    : 'FREE'}
              </span>
              {application.payment_status === 'PENDING_VERIFY' && (
                <>
                  <button type="button" className="btn btn-gold py-2" disabled={savingId === application.id} onClick={() => void verifyPayment(application)}>
                    {savingId === application.id ? 'Verifying...' : 'Verify payment'}
                  </button>
                  <button type="button" className="btn btn-outline py-2 text-red-700" disabled={savingId === application.id} onClick={() => void rejectPayment(application)}>
                    Reject transfer
                  </button>
                </>
              )}
              {application.status !== 'APPROVED' && (
                <button type="button" className="btn btn-primary py-2" disabled={savingId === application.id || !['FREE','PAID'].includes(application.payment_status || 'FREE')} onClick={() => void update(application, 'APPROVED')}>
                  {savingId === application.id ? 'Saving...' : 'Approve'}
                </button>
              )}
              {application.status !== 'DECLINED' && (
                <button type="button" className="btn btn-outline py-2 text-red-700" disabled={savingId === application.id || ['PENDING_API','PENDING_VERIFY'].includes(application.payment_status || '')} onClick={() => void update(application, 'DECLINED')}>
                  Decline
                </button>
              )}
            </div>
          </article>
        ))
      ) : <div className="card p-5 text-sm text-slate-500">No volunteer applications have been submitted yet.</div>}
      {volunteerPageCount > 1 && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-100 p-3 text-sm">
          <button type="button" className="btn btn-outline py-2" disabled={volunteerPage === 1} onClick={() => setVolunteerPage(value => Math.max(1, value - 1))}>Previous</button>
          <span>Page {volunteerPage} of {volunteerPageCount}</span>
          <button type="button" className="btn btn-outline py-2" disabled={volunteerPage === volunteerPageCount} onClick={() => setVolunteerPage(value => Math.min(volunteerPageCount, value + 1))}>Next</button>
        </div>
      )}
      {selected && (
        <div className="admin-modal-backdrop" role="presentation" onClick={() => setSelected(null)}>
          <section className="admin-modal-card" role="dialog" aria-modal="true" aria-labelledby="volunteer-details-title" onClick={event => event.stopPropagation()}>
            <header className="flex items-start justify-between gap-4">
              <div><p className="admin-overline">{selected.program_title}</p><h2 id="volunteer-details-title" className="mt-1 text-xl font-black text-emerald-950">{selected.full_name}</h2></div>
              <button type="button" className="btn btn-outline px-3 py-2" aria-label="Close application details" onClick={() => setSelected(null)}><X size={18} /></button>
            </header>
            <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
              <div><dt className="font-bold text-slate-500">Email</dt><dd><a className="hover:underline" href={`mailto:${selected.email}`}>{selected.email}</a></dd></div>
              <div><dt className="font-bold text-slate-500">Phone</dt><dd><a className="hover:underline" href={`tel:${selected.phone}`}>{selected.phone}</a></dd></div>
              <div><dt className="font-bold text-slate-500">Payment</dt><dd>{selected.payment_status || 'FREE'} · GHS {Number(selected.amount_due_ghs || 0).toFixed(2)} due · GHS {Number(selected.amount_paid_ghs || 0).toFixed(2)} paid</dd></div>
              {selected.momo_reference_id && <div><dt className="font-bold text-slate-500">MoMo payment reference</dt><dd>{selected.momo_reference_id}</dd></div>}
              <div><dt className="font-bold text-slate-500">Preferred role</dt><dd>{selected.preferred_role}</dd></div>
              <div><dt className="font-bold text-slate-500">Applied</dt><dd>{new Date(selected.created_at).toLocaleString()}</dd></div>
              <div><dt className="font-bold text-slate-500">Availability</dt><dd className="whitespace-pre-wrap">{selected.availability}</dd></div>
              <div><dt className="font-bold text-slate-500">Relevant experience</dt><dd className="whitespace-pre-wrap">{selected.experience || 'Not provided'}</dd></div>
              <div className="sm:col-span-2"><dt className="font-bold text-slate-500">Motivation</dt><dd className="whitespace-pre-wrap">{selected.motivation}</dd></div>
              {selected.custom_answers && Object.keys(selected.custom_answers).length > 0 && (
                <div className="sm:col-span-2"><dt className="font-bold text-slate-500">Additional answers</dt><dd><SubmissionAnswers value={selected.custom_answers} questions={formQuestions} /></dd></div>
              )}
            </dl>
            <form onSubmit={event => void saveNotes(event, selected)} className="mt-5 grid gap-2 border-t border-slate-100 pt-5">
              <label className="grid gap-2 text-sm font-bold">Admin notes<textarea className="input" name="admin_notes" defaultValue={selected.admin_notes || ''} rows={3} maxLength={5000} /></label>
              <button className="btn btn-primary justify-self-start" disabled={savingId === selected.id}>{savingId === selected.id ? 'Saving...' : 'Save notes'}</button>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
