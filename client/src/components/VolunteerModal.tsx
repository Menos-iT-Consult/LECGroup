import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { FormQuestion, PaymentMethod, PaymentSettings, PaymentStatus, Program } from '../types';
import { collectCustomAnswers, CustomQuestionFields } from '../public/CustomQuestionFields';
import { MomoCopyButton } from './MomoCopyButton';

interface VolunteerApplicationPayment {
  id: string;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  amount_due_ghs: number | string;
}

export function VolunteerModal({ program, settings, onClose }: { program: Program; settings: PaymentSettings; onClose: () => void }) {
  const momoNumber = settings.fallback_number?.trim() || '';
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [method, setMethod] = useState<'MOMO_API' | 'MOMO_FALLBACK'>('MOMO_API');
  const [transactionId, setTransactionId] = useState('');
  const [applicationId, setApplicationId] = useState<string | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | null>(null);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [formQuestions, setFormQuestions] = useState<FormQuestion[]>([]);
  const [formQuestionsLoading, setFormQuestionsLoading] = useState(true);
  const [formQuestionsError, setFormQuestionsError] = useState('');
  const fee = program.volunteer_fee_enabled ? Number(program.volunteer_fee_ghs || 0) : 0;
  const feeRequired = fee > 0;
  const paymentMethods: Array<'MOMO_API' | 'MOMO_FALLBACK'> = [];
  if (settings.momo_api_enabled !== false) paymentMethods.push('MOMO_API');
  if (settings.fallback_enabled !== false) paymentMethods.push('MOMO_FALLBACK');
  const selectedMethod = paymentMethods.includes(method) ? method : paymentMethods[0] || 'MOMO_API';

  useEffect(() => {
    api<FormQuestion[]>('/api/forms/volunteer')
      .then(setFormQuestions)
      .catch(loadError => setFormQuestionsError(errorMessage(loadError)))
      .finally(() => setFormQuestionsLoading(false));
  }, []);

  const checkPayment = async (id: string) => {
    setCheckingPayment(true);
    setError('');
    try {
      for (let attempt = 0; attempt < 30; attempt += 1) {
        await new Promise(resolve => setTimeout(resolve, 3000));
        const status = await api<{ status: PaymentStatus }>(`/api/volunteer-applications/${id}/payment-status`);
        setPaymentStatus(status.status);
        if (status.status === 'PAID') {
          setSent(true);
          return;
        }
        if (status.status === 'FAILED') {
          setError('Payment failed. You can retry the application with the same details.');
          return;
        }
        if (status.status !== 'PENDING_API') return;
      }
    } catch (statusError: unknown) {
      setError(errorMessage(statusError));
    } finally {
      setCheckingPayment(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const application = await api<VolunteerApplicationPayment>('/api/volunteer-applications', {
        method: 'POST',
        body: JSON.stringify({
          program_id: program.id,
          full_name: String(form.get('full_name') || ''),
          email: String(form.get('email') || ''),
          phone: String(form.get('phone') || ''),
          preferred_role: String(form.get('preferred_role') || ''),
          availability: String(form.get('availability') || ''),
          experience: String(form.get('experience') || ''),
          motivation: String(form.get('motivation') || ''),
          custom_answers: collectCustomAnswers(form, formQuestions),
          ...(feeRequired ? {
            payment_method: selectedMethod,
            ...(selectedMethod === 'MOMO_FALLBACK' ? { momo_transaction_id: transactionId } : {})
          } : {})
        })
      });
      setApplicationId(application.id);
      setPaymentStatus(application.payment_status);
      if (application.payment_status === 'PENDING_API') {
        void checkPayment(application.id);
      } else {
        setSent(true);
      }
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-3" role="presentation" onClick={onClose}>
      <section
        className="max-h-[94vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white"
        role="dialog"
        aria-modal="true"
        aria-labelledby="volunteer-modal-title"
        onClick={event => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b px-5 py-4">
          <div>
            <p className="text-xs font-black text-amber-600">VOLUNTEER FOR</p>
            <h2 id="volunteer-modal-title" className="text-xl font-black text-emerald-950">{program.title}</h2>
          </div>
          <button type="button" className="btn btn-outline px-3 py-2" aria-label="Close volunteer form" onClick={onClose}><X size={18} /></button>
        </header>
        {sent ? (
          <div className="p-6" role="status">
            <div className="rounded-xl bg-emerald-50 p-5 text-emerald-900">
              <b>{paymentStatus === 'PENDING_VERIFY' ? 'Payment submitted for verification.' : 'Application received.'}</b>
              <p className="mt-2 text-sm">
                {paymentStatus === 'PENDING_VERIFY'
                  ? 'Your application will enter review after the transfer is verified.'
                  : feeRequired
                    ? 'Your payment is confirmed. Our team will review your application and email you with an update.'
                    : 'Our team will review your application and email you with an update.'}
              </p>
            </div>
            <button type="button" className="btn btn-primary mt-5 w-full" onClick={onClose}>Done</button>
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-3 p-5" aria-label="Volunteer application" aria-busy={formQuestionsLoading}>
            {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
            {formQuestionsError && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">Volunteer form questions could not be loaded: {formQuestionsError}</p>}
            {feeRequired && (
              <section className="grid gap-3 rounded-xl bg-amber-50 p-4 text-sm">
                <div>
                  <b>Volunteer application fee: GHS {fee.toFixed(2)}</b>
                  <p className="mt-1 text-slate-600">This fee is non-refundable and must be paid with your application.</p>
                </div>
                {paymentMethods.length ? (
                  <div className="grid grid-cols-2 gap-2">
                    {paymentMethods.includes('MOMO_API') && (
                      <button type="button" aria-pressed={selectedMethod === 'MOMO_API'} onClick={() => setMethod('MOMO_API')} className={`rounded-xl border p-3 text-left ${selectedMethod === 'MOMO_API' ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
                        <b>Instant MoMo</b><div className="text-xs">STK Push prompt</div>
                      </button>
                    )}
                    {paymentMethods.includes('MOMO_FALLBACK') && (
                      <button type="button" aria-pressed={selectedMethod === 'MOMO_FALLBACK'} onClick={() => setMethod('MOMO_FALLBACK')} className={`rounded-xl border p-3 text-left ${selectedMethod === 'MOMO_FALLBACK' ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
                        <b>Official Number</b><div className="text-xs">Manual transfer</div>
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="rounded-lg bg-red-50 p-3 text-red-700">No volunteer payment method is currently available. Please contact the program team.</p>
                )}
                {selectedMethod === 'MOMO_FALLBACK' && paymentMethods.includes('MOMO_FALLBACK') && (
                  <div className="rounded-lg bg-white p-3">
                    <b>{settings.fallback_account_name || 'LEC Group'}</b>
                    <div className="mt-1 text-xl font-black">{momoNumber || 'Official MoMo number unavailable'}</div>
                    {momoNumber && <MomoCopyButton number={momoNumber} className="mt-2 py-2" />}
                    {settings.fallback_instructions && <p className="mt-2 whitespace-pre-wrap text-slate-600">{settings.fallback_instructions}</p>}
                    <label className="mt-3 grid gap-1 font-bold">
                      MoMo Transaction ID
                      <input className="input" value={transactionId} onChange={event => setTransactionId(event.target.value)} maxLength={200} required />
                    </label>
                  </div>
                )}
                {paymentStatus === 'PENDING_API' && (
                  <div className="flex items-center justify-between gap-3 rounded-lg bg-white p-3" role="status">
                    <span>{checkingPayment ? 'Waiting for MoMo payment confirmation…' : 'Payment is still pending.'}</span>
                    {applicationId && !checkingPayment && <button type="button" className="btn btn-outline py-2" onClick={() => void checkPayment(applicationId)}>Check payment</button>}
                  </div>
                )}
              </section>
            )}
            <label className="grid gap-1 text-sm font-bold text-slate-700">
              Full name
              <input className="input" name="full_name" autoComplete="name" minLength={2} maxLength={160} required />
            </label>
            <label className="grid gap-1 text-sm font-bold text-slate-700">
              Email
              <input className="input" name="email" type="email" autoComplete="email" required />
            </label>
            <label className="grid gap-1 text-sm font-bold text-slate-700">
              Phone
              <input className="input" name="phone" type="tel" autoComplete="tel" minLength={9} maxLength={40} required />
            </label>
            <label className="grid gap-1 text-sm font-bold text-slate-700">
              Preferred volunteer role
              <select className="input" name="preferred_role" required defaultValue="">
                <option value="" disabled>Select a role</option>
                <option>Guest welcome and check-in</option>
                <option>Ushering and attendee support</option>
                <option>Program and speaker support</option>
                <option>Media and content</option>
                <option>Event logistics</option>
                <option>Other</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm font-bold text-slate-700">
              Availability
              <textarea className="input" name="availability" rows={2} maxLength={1000} placeholder="Share the days or times you are available" required />
            </label>
            <label className="grid gap-1 text-sm font-bold text-slate-700">
              Relevant experience <span className="font-normal text-slate-500">(optional)</span>
              <textarea className="input" name="experience" rows={2} maxLength={3000} placeholder="Previous volunteering or related skills" />
            </label>
            <label className="grid gap-1 text-sm font-bold text-slate-700">
              Why would you like to volunteer?
              <textarea className="input" name="motivation" rows={3} minLength={10} maxLength={3000} required />
            </label>
            {formQuestionsLoading
              ? <p className="py-2 text-sm text-slate-500" role="status">Loading additional questions...</p>
              : <CustomQuestionFields fields={formQuestions} />}
            <button className="btn btn-primary w-full" disabled={busy || checkingPayment || formQuestionsLoading || Boolean(formQuestionsError) || paymentStatus === 'PENDING_API' || (feeRequired && paymentMethods.length === 0)}>{busy ? 'Submitting...' : feeRequired ? `Pay GHS ${fee.toFixed(2)} and apply` : 'Submit volunteer application'}</button>
            <p className="text-xs leading-5 text-slate-500">Applications are reviewed by the program team. You will receive an email with their decision.</p>
          </form>
        )}
      </section>
    </div>
  );
}
