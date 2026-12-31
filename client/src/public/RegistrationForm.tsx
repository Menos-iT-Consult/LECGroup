import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { jsPDF } from 'jspdf';
import { ArrowRight, CheckCircle2, Download } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { FormQuestion, PaymentSettings, Program, Registration } from '../types';
import { CustomQuestionFields, collectCustomAnswers } from './CustomQuestionFields';
import { MomoCopyButton } from '../components/MomoCopyButton';
import { Footer, Header } from '../components/SiteChrome';

export function RegistrationForm({ program, settings }: { program: Program; settings: PaymentSettings }) {
  const isMasterclass = program.type === 'MASTERCLASS';
  const formKey = isMasterclass ? 'masterclass' : 'registration';
  const momoNumber = settings.fallback_number || '024 504 0255';
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [method, setMethod] = useState<'MOMO_API' | 'MOMO_FALLBACK'>(
    settings.momo_api_enabled === false ? 'MOMO_FALLBACK' : 'MOMO_API'
  );
  const [transactionId, setTransactionId] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [registration, setRegistration] = useState<Registration | null>(null);
  const [promoCode, setPromoCode] = useState<string>('');
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discount_type: 'PERCENTAGE' | 'AMOUNT';
    discount_percent: number;
    discount_amount: number;
  } | null>(null);
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoError, setPromoError] = useState('');
  const [formQuestions, setFormQuestions] = useState<FormQuestion[]>([]);
  const [formQuestionsError, setFormQuestionsError] = useState<string>('');
  const [formQuestionsLoading, setFormQuestionsLoading] = useState<boolean>(true);
  const [selectedTierId, setSelectedTierId] = useState<string>('');
  const pricingTiers = program.pricing_tiers || [];
  const selectedTier = pricingTiers.find(tier => tier.id === selectedTierId);
  const selectedTierPrice = selectedTier ? Number(selectedTier.price_ghs) : Number(program.price_ghs);
  const instantPaymentEnabled = settings.momo_api_enabled !== false;
  const manualPaymentEnabled = settings.fallback_enabled !== false;
  const selectedPaymentMethodEnabled = method === 'MOMO_API' ? instantPaymentEnabled : manualPaymentEnabled;
  const appliedDiscount = appliedPromo
    ? appliedPromo.discount_type === 'AMOUNT'
      ? Math.min(selectedTierPrice, Number(appliedPromo.discount_amount))
      : Math.min(selectedTierPrice, selectedTierPrice * Number(appliedPromo.discount_percent) / 100)
    : 0;
  const discountedPrice = Math.max(0, selectedTierPrice - appliedDiscount);
  const requiresPayment = (pricingTiers.length
    ? Boolean(selectedTier && selectedTierPrice > 0)
    : program.is_paid) && discountedPrice > 0;

  useEffect(() => {
    setFormQuestionsLoading(true);
    setFormQuestionsError('');
    setFormQuestions([]);
    api<FormQuestion[]>(`/api/forms/${formKey}`)
      .then(setFormQuestions)
      .catch(error => setFormQuestionsError(errorMessage(error)))
      .finally(() => setFormQuestionsLoading(false));
  }, [formKey]);

  useEffect(() => {
    setAppliedPromo(null);
    setPromoError('');
  }, [selectedTierId]);

  const applyPromo = async () => {
    const code = promoCode.trim();
    if (!code) return;
    setPromoBusy(true);
    setPromoError('');
    try {
      const promo = await api<{
        code: string;
        discount_type: 'PERCENTAGE' | 'AMOUNT';
        discount_percent: number | string;
        discount_amount: number | string;
      }>('/api/promo-codes/validate', {
        method: 'POST',
        body: JSON.stringify({ code })
      });
      setAppliedPromo({
        code: promo.code,
        discount_type: promo.discount_type,
        discount_percent: Number(promo.discount_percent),
        discount_amount: Number(promo.discount_amount)
      });
      setPromoCode(promo.code);
    } catch (promoLoadError: unknown) {
      setAppliedPromo(null);
      setPromoError(errorMessage(promoLoadError));
    } finally {
      setPromoBusy(false);
    }
  };

  const poll = async (id: string): Promise<void> => {
    setStep(2);
    for (let i = 0; i < 30; i++) {
      await new Promise(resolve => setTimeout(resolve, 3000));
      try {
        const status = await api<{ status: Registration['payment_status'] }>(`/api/registrations/${id}/payment-status`);
        setRegistration(current => current ? { ...current, payment_status: status.status } : current);
        if (['PAID', 'FAILED'].includes(status.status)) {
          setStep(3);
          return;
        }
      } catch {}
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (requiresPayment && !selectedPaymentMethodEnabled) {
      setError('The selected payment method is currently unavailable.');
      return;
    }
    if (requiresPayment && method === 'MOMO_FALLBACK' && !transactionId.trim()) {
      setError('Enter the MoMo Transaction ID before continuing.');
      return;
    }
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const body = {
      program_id: program.id,
      full_name: String(form.get('full_name') ?? ''),
      email: String(form.get('email') ?? ''),
      phone: String(form.get('phone') ?? ''),
      communications_opt_in: true,
      institution: String(form.get('institution') ?? ''),
      level_or_role: String(form.get('level_or_role') ?? ''),
      promo_code: requiresPayment ? appliedPromo?.code || '' : '',
      tier_id: selectedTier?.id,
      payment_method: requiresPayment ? method : 'FREE',
      custom_answers: collectCustomAnswers(form, formQuestions),
      ...(method === 'MOMO_FALLBACK' ? { momo_transaction_id: transactionId } : {})
    };
    try {
      const result = await api<Registration>('/api/registrations', { method: 'POST', body: JSON.stringify(body) });
      setRegistration(result);
      if (result.payment_status === 'PENDING_API') poll(result.id);
      else setStep(3);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <Header />
      <main>
        <section className="hero-section programs-hero text-white">
          <div className="relative z-10 mx-auto max-w-7xl px-5 py-12 md:py-16">
            <a href={`/program/?slug=${encodeURIComponent(program.slug)}`} className="btn border border-white/35 text-white">Back to program</a>
            <p className="hero-kicker mt-8">{isMasterclass ? 'Masterclass application' : 'Program registration'}</p>
            <h1 className="hero-title mt-4">{program.title}</h1>
          </div>
        </section>
        <section className="mx-auto max-w-3xl px-5 py-12">
          <div className="card overflow-hidden">
            <div className="border-b px-5 py-4">
              <p className="text-xs font-black text-amber-600">{isMasterclass ? 'APPLY FOR' : 'REGISTER FOR'}</p>
              <h2 className="font-black">{program.title}</h2>
            </div>
            <div className="p-5">
          {step === 1 && (
            <form onSubmit={submit} className="grid gap-3">
              <input className="input" name="full_name" placeholder="Full name" required />
              <input className="input" name="phone" placeholder="MoMo / phone number" required />
              <input className="input" name="email" type="email" placeholder="Email address" required />
              {pricingTiers.length > 0 && (
                <fieldset className="grid gap-3">
                  <legend className="text-sm font-bold">Choose your registration tier</legend>
                  {pricingTiers.map(tier => {
                    const selected = selectedTierId === tier.id;
                    const price = Number(tier.price_ghs);
                    return (
                      <label key={tier.id} className={`tier-choice-card ${selected ? 'tier-choice-card-selected' : ''}`}>
                        <span className="flex items-start gap-3">
                          <input
                            type="radio"
                            name="tier_id"
                            value={tier.id}
                            required
                            checked={selected}
                            onChange={() => setSelectedTierId(tier.id)}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-baseline justify-between gap-2">
                              <span className="font-bold">{tier.name}</span>
                              <span className="font-black text-emerald-900">{price === 0 ? 'FREE' : `GHS ${price.toFixed(2)}`}</span>
                            </span>
                            {tier.benefits.length > 0 && (
                              <ul className="mt-2 grid gap-1 text-sm font-normal text-slate-600">
                                {tier.benefits.map((benefit, index) => <li key={`${tier.id}-${index}`}>• {benefit}</li>)}
                              </ul>
                            )}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </fieldset>
              )}
              {formQuestionsError && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{isMasterclass ? 'Masterclass application questions' : 'Registration questions'} could not be loaded: {formQuestionsError}</div>}
              <CustomQuestionFields fields={formQuestions} />
              {(pricingTiers.some(tier => Number(tier.price_ghs) > 0) || (!pricingTiers.length && program.is_paid)) && (
                <div className="grid gap-2">
                  <div className="flex gap-2">
                    <input
                      className="input"
                      value={promoCode}
                      onChange={event => {
                        setPromoCode(event.target.value.toUpperCase());
                        setAppliedPromo(null);
                        setPromoError('');
                      }}
                      placeholder="Promo code (optional)"
                    />
                    {promoCode.trim() && (
                      <button type="button" className="btn btn-outline whitespace-nowrap" disabled={promoBusy} onClick={() => void applyPromo()}>
                        {promoBusy ? 'Applying...' : 'Apply'}
                      </button>
                    )}
                  </div>
                  {promoError && <p className="text-sm text-red-700" role="alert">{promoError}</p>}
                  {appliedPromo && (
                    <p className="text-sm font-bold text-emerald-800">
                      Promo applied: GHS {appliedDiscount.toFixed(2)} off. Final cost: GHS {discountedPrice.toFixed(2)}.
                    </p>
                  )}
                </div>
              )}
              {requiresPayment && (
                <>
                  <p className="mt-2 text-sm font-bold">Choose payment method</p>
                  <div className="grid grid-cols-2 gap-2">
                    {instantPaymentEnabled && (
                      <button type="button" onClick={() => setMethod('MOMO_API')} className={`rounded-xl border p-3 text-left ${method === 'MOMO_API' ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200'}`}><b>Instant MoMo</b><div className="text-xs">STK Push prompt</div></button>
                    )}
                    {manualPaymentEnabled && (
                      <button type="button" onClick={() => setMethod('MOMO_FALLBACK')} className={`rounded-xl border p-3 text-left ${method === 'MOMO_FALLBACK' ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200'}`}><b>Official Number</b><div className="text-xs">Manual transfer</div></button>
                    )}
                  </div>
                </>
              )}
              {requiresPayment && !instantPaymentEnabled && !manualPaymentEnabled && (
                <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
                  Registration payment is temporarily unavailable. Please try again later.
                </p>
              )}
              {requiresPayment && method === 'MOMO_FALLBACK' && (
                <div className="rounded-xl bg-amber-50 p-4 text-sm">
                  <b>{settings.fallback_account_name || 'Success Africa / LEC Group'}</b>
                  <div className="mt-2 text-2xl font-black">{momoNumber}</div>
                  <div>Amount: <b>GHS {discountedPrice.toFixed(2)}</b></div>
                  <MomoCopyButton number={momoNumber} className="mt-3 py-2" />
                  <input className="input mt-3" value={transactionId} onChange={event => setTransactionId(event.target.value)} placeholder="MoMo Transaction ID" required />
                </div>
              )}
              {error && <div className="rounded-lg bg-red-50 p-3 text-sm font-bold text-red-700">{error}</div>}
              <button disabled={busy || formQuestionsLoading || Boolean(formQuestionsError) || (pricingTiers.length > 0 && !selectedTier) || (requiresPayment && !selectedPaymentMethodEnabled)} className="btn btn-primary">{busy ? 'Processing...' : formQuestionsLoading ? 'Loading form...' : isMasterclass ? 'Continue to Application' : 'Continue to Registration'} <ArrowRight size={16}/></button>
            </form>
          )}
          {step === 2 && (
            <div className="py-10 text-center">
              <div className="mx-auto h-14 w-14 animate-spin rounded-full border-4 border-emerald-100 border-t-emerald-700" />
              <h3 className="mt-5 text-xl font-black">Waiting for MoMo PIN approval...</h3>
              <p className="mt-2 text-sm text-slate-500">Do not close this window.</p>
              <button onClick={() => { setMethod('MOMO_FALLBACK'); setStep(1); }} className="btn btn-outline mt-5">Switch to Official Number</button>
            </div>
          )}
          {step === 3 && registration && (
            <div className="text-center">
              <div className={`mx-auto grid h-14 w-14 place-items-center rounded-full ${['FREE','PAID'].includes(registration.payment_status) ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}><CheckCircle2 /></div>
              <h3 className="mt-3 text-2xl font-black">{isMasterclass
                ? ['FREE','PAID'].includes(registration.payment_status) ? 'Application Confirmed' : 'Application Received'
                : ['FREE','PAID'].includes(registration.payment_status) ? 'Registration Confirmed' : 'Pending Verification'}</h3>
              <p className="mt-1 text-sm text-slate-500">{program.title}</p>
              {registration.tier_name && <p className="mt-2 text-sm font-bold text-emerald-900">Selected tier: {registration.tier_name}</p>}
              {registration.momo_reference_id && (
                <p className="mt-2 text-sm text-slate-600">
                  MoMo reference: <span className="font-bold text-slate-900">{registration.momo_reference_id}</span>
                </p>
              )}
              {['FREE','PAID'].includes(registration.payment_status) ? (
                <>
                  <div className="mx-auto my-5 w-fit rounded-2xl border-8 border-white bg-white shadow"><QRCodeSVG value={registration.ticket_code} size={170} /></div>
                  <div className="text-xl font-black tracking-wider">{registration.ticket_code}</div>
                  <div className="mt-5 flex flex-wrap justify-center gap-3">
                    <button onClick={() => window.print()} className="btn btn-primary"><Download size={16}/> Print Pass</button>
                    <button onClick={() => {
                      const pdf = new jsPDF({ unit: 'pt', format: 'a5' });
                      pdf.setFillColor(18,55,42);
                      pdf.rect(0,0,420,595,'F');
                      pdf.setTextColor(242,201,76);
                      pdf.setFont('helvetica','bold');
                      pdf.setFontSize(24);
                      pdf.text('SUCCESS AFRICA',210,80,{align:'center'});
                      pdf.setTextColor(255,255,255);
                      pdf.setFontSize(18);
                      pdf.text(program.title,210,130,{align:'center',maxWidth:340});
                      pdf.text(registration.full_name,210,220,{align:'center',maxWidth:340});
                      pdf.setFontSize(14);
                      pdf.text(`TICKET ${registration.ticket_code}`,210,270,{align:'center'});
                      pdf.save(`${registration.ticket_code}.pdf`);
                    }} className="btn btn-gold"><Download size={16}/> Download PDF</button>
                  </div>
                </>
              ) : (
                <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
                  Your payment is pending approval. Your QR pass will be available after approval.
                </p>
              )}
              <a href={`/program/?slug=${encodeURIComponent(program.slug)}`} className="btn btn-outline mt-5 w-full">Back to program</a>
            </div>
          )}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
