import { useEffect, useState } from 'react';
import type { FormQuestion, Program, Registration } from '../types';
import { errorMessage } from '../lib/api';
import { SubmissionAnswers } from './SubmissionAnswers';

type PaymentFilter = 'ALL' | Registration['payment_status'];

export function AdminMasterclassApplications({ rows, programs, formQuestions, onApprove }: {
  rows: Registration[];
  programs: Program[];
  formQuestions: FormQuestion[];
  onApprove: (id: string) => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [programFilter, setProgramFilter] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('ALL');
  const [page, setPage] = useState(1);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const applications = rows.filter(row => row.program_type === 'MASTERCLASS');
  const filtered = applications.filter(application => {
    const matchesProgram = programFilter === 'ALL' || application.program_id === programFilter;
    const matchesPayment = paymentFilter === 'ALL' || application.payment_status === paymentFilter;
    const haystack = `${application.full_name} ${application.email} ${application.phone} ${application.title || ''} ${application.ticket_code}`.toLowerCase();
    return matchesProgram && matchesPayment && haystack.includes(search.trim().toLowerCase());
  });
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pagedApplications = filtered.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => setPage(1), [search, programFilter, paymentFilter]);

  const exportParams = new URLSearchParams({ program_type: 'MASTERCLASS' });
  if (programFilter !== 'ALL') exportParams.set('program_id', programFilter);
  if (paymentFilter !== 'ALL') exportParams.set('payment_status', paymentFilter);

  const verifyPayment = async (id: string) => {
    setSavingId(id);
    setError('');
    try {
      await onApprove(id);
    } catch (verifyError: unknown) {
      setError(errorMessage(verifyError));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="mt-5 grid gap-4">
      <div>
        <h2 className="text-xl font-black">Masterclass applications</h2>
        <p className="mt-1 text-sm text-slate-500">{applications.length} application{applications.length === 1 ? '' : 's'} across all masterclasses.</p>
      </div>
      <div className="card grid gap-3 p-4 md:grid-cols-[minmax(12rem,1fr)_minmax(12rem,1fr)_minmax(10rem,.7fr)_auto]">
        <label className="sr-only" htmlFor="masterclass-application-search">Search applications</label>
        <input id="masterclass-application-search" className="input" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, email or ticket" />
        <label className="sr-only" htmlFor="masterclass-application-program">Filter by masterclass</label>
        <select id="masterclass-application-program" className="input" value={programFilter} onChange={event => setProgramFilter(event.target.value)}>
          <option value="ALL">All masterclasses</option>
          {programs.filter(program => program.type === 'MASTERCLASS').map(program => (
            <option key={program.id} value={program.id}>{program.title}</option>
          ))}
        </select>
        <label className="sr-only" htmlFor="masterclass-application-payment">Filter by payment status</label>
        <select id="masterclass-application-payment" className="input" value={paymentFilter} onChange={event => setPaymentFilter(event.target.value as PaymentFilter)}>
          <option value="ALL">All payment statuses</option>
          <option value="FREE">Free</option>
          <option value="PAID">Paid</option>
          <option value="PENDING_VERIFY">Pending verification</option>
          <option value="PENDING_API">Payment processing</option>
          <option value="FAILED">Failed</option>
        </select>
        <a className="btn btn-outline whitespace-nowrap" href={`/api/admin/registrations/export?${exportParams.toString()}`} target="_blank" rel="noopener noreferrer">Export CSV</a>
      </div>
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="p-4">Applicant</th><th>Masterclass</th><th>Tier / MoMo reference</th><th>Payment</th><th>Ticket</th><th>Applied</th><th /></tr>
          </thead>
          <tbody>
            {pagedApplications.map(application => (
              <tr key={application.id} className="border-t align-top">
                <td className="p-4">
                  <b>{application.full_name}</b>
                  <div><a className="text-xs text-slate-500 hover:underline" href={`mailto:${application.email}`}>{application.email}</a></div>
                  <div className="text-xs text-slate-500">{application.phone}</div>
                  {application.custom_answers && Object.keys(application.custom_answers).length > 0 && (
                    <div className="mt-2"><SubmissionAnswers value={application.custom_answers} questions={formQuestions} /></div>
                  )}
                </td>
                <td>{application.title}</td>
                <td className="py-3">
                  <div>{application.tier_name || '—'}</div>
                  {application.momo_reference_id && <div className="mt-1 text-xs text-slate-500">MoMo: {application.momo_reference_id}</div>}
                </td>
                <td><span className={`badge ${['FREE','PAID'].includes(application.payment_status) ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{application.payment_status}</span></td>
                <td className="font-mono font-bold">{application.ticket_code}</td>
                <td>{application.created_at ? new Date(application.created_at).toLocaleDateString() : '—'}</td>
                <td className="pr-4">
                  {application.payment_status === 'PENDING_VERIFY' && (
                    <button type="button" className="btn btn-gold py-2" disabled={savingId === application.id} onClick={() => void verifyPayment(application.id)}>
                      {savingId === application.id ? 'Approving…' : 'Approve payment'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && <p className="p-5 text-sm text-slate-500">{applications.length ? 'No applications match these filters.' : 'No masterclass applications have been submitted yet.'}</p>}
      </div>
      {pageCount > 1 && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-100 p-3 text-sm">
          <button type="button" className="btn btn-outline py-2" disabled={page === 1} onClick={() => setPage(current => Math.max(1, current - 1))}>Previous</button>
          <span>Page {page} of {pageCount}</span>
          <button type="button" className="btn btn-outline py-2" disabled={page === pageCount} onClick={() => setPage(current => Math.min(pageCount, current + 1))}>Next</button>
        </div>
      )}
    </section>
  );
}
