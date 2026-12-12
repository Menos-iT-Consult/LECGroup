import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { jsPDF } from 'jspdf';
import type { FormEvent } from 'react';
import { ArrowRight, CalendarDays, CheckCircle2, Copy, Download, Landmark, MapPin, Search, Send, X } from 'lucide-react';
import type {
  ContentSpeaker, FormQuestion, PartnerInquiryInput,
  PaymentSettings, PageSettings, Program, ProgramAgendaItem, ProgramType, PublicPageContent, Registration
} from './types';
import { api, errorMessage } from './lib/api';
import { Footer, Header } from './components/SiteChrome';
export { Footer, Header } from './components/SiteChrome';

function CustomQuestionFields({ fields }: { fields: FormQuestion[] }) {
  const [multipleChoiceAnswers, setMultipleChoiceAnswers] = useState<Record<string, string[]>>({});

  const updateMultipleChoice = (fieldId: string, option: string, checked: boolean, checkbox: HTMLInputElement) => {
    checkbox.closest('.grid')?.querySelector<HTMLInputElement>('input[data-multiple-choice-required]')
      ?.setCustomValidity('');
    setMultipleChoiceAnswers(current => {
      const selected = current[fieldId] || [];
      return {
        ...current,
        [fieldId]: checked
          ? [...selected.filter(value => value !== option), option]
          : selected.filter(value => value !== option)
      };
    });
  };

  return <>{fields.map(field => {
    const name = `custom_${field.id}`;
    const required = field.required && field.type !== 'multiple_choice';
    const inputClass = 'input';
    let control: React.ReactNode;
    switch (field.type) {
      case 'paragraph':
        control = <textarea className={inputClass} name={name} rows={3} required={required} />;
        break;
      case 'single_choice':
        control = <div className="grid gap-2">{field.options.map(option => <label key={option} className="form-choice-control flex items-center gap-2 text-sm"><input type="radio" name={name} value={option} required={required} />{option}</label>)}</div>;
        break;
      case 'multiple_choice':
        control = (
          <div className="grid gap-2">
            {field.options.map(option => (
              <label key={option} className="form-choice-control flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name={name}
                  value={option}
                  checked={(multipleChoiceAnswers[field.id] || []).includes(option)}
                  onChange={event => updateMultipleChoice(field.id, option, event.target.checked, event.target)}
                />
                {option}
              </label>
            ))}
            <input
              className="sr-only"
              type="text"
              tabIndex={-1}
              aria-hidden="true"
              data-multiple-choice-required
              required={field.required}
              value={(multipleChoiceAnswers[field.id] || []).join(',')}
              onChange={() => {}}
              onInvalid={event => event.currentTarget.setCustomValidity('Select at least one option.')}
            />
          </div>
        );
        break;
      case 'dropdown':
        control = <select className={inputClass} name={name} required={required}><option value="">Select an option</option>{field.options.map(option => <option key={option} value={option}>{option}</option>)}</select>;
        break;
      case 'checkbox':
        control = <label className="form-choice-control flex items-center gap-2 text-sm"><input type="checkbox" name={name} value="true" required={required} />Yes</label>;
        break;
      default:
        control = <input className={inputClass} name={name} type={field.type === 'short_text' ? 'text' : field.type} required={required} />;
    }
    return <div key={field.id} className="grid gap-2 text-sm font-bold"><span>{field.label}{field.required && <span className="text-red-600"> *</span>}</span>{control}</div>;
  })}</>;
}

function collectCustomAnswers(form: FormData, fields: FormQuestion[]): Record<string, unknown> {
  return Object.fromEntries(fields.map(field => {
    const name = `custom_${field.id}`;
    if (field.type === 'checkbox') return [field.id, form.has(name)];
    if (field.type === 'multiple_choice') return [field.id, form.getAll(name).map(String)];
    return [field.id, String(form.get(name) ?? '')];
  }));
}

export function CookieBanner() {
  const [visible, setVisible] = useState<boolean>(() => typeof window !== 'undefined' && !localStorage.getItem('success-africa-cookie-consent'));
  if (!visible) return null;
  return (
    <div className="fixed bottom-4 left-4 right-4 z-[60] mx-auto max-w-2xl rounded-2xl border border-white/10 bg-[#0b2a20] p-4 text-sm text-white shadow-2xl md:flex md:items-center md:gap-5">
      <p className="flex-1 text-white/75">This site uses essential cookies for core features. It does not use analytics or advertising cookies.</p>
      <button onClick={() => { localStorage.setItem('success-africa-cookie-consent','essential'); setVisible(false); }} className="btn btn-gold mt-3 px-4 py-2 md:mt-0">Continue</button>
      <a href="/privacy/" className="mt-3 inline-block text-[#f2c94c] md:mt-0">Privacy</a>
    </div>
  );
}

export function PolicyPage({ terms = false }: { terms?: boolean }) {
  const [metadata, setMetadata] = useState<{ privacy_policy?: string; terms?: string; title?: string }>({});
  useEffect(() => {
    api<{ privacy_policy?: string; terms?: string; title?: string }>('/api/metadata').then(setMetadata).catch(console.error);
  }, []);
  return (
    <div>
      <Header />
      <main className="mx-auto max-w-4xl px-5 py-16">
        <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">Legal</p>
        <h1 className="section-title mt-3">{terms ? 'Terms of Use' : 'Privacy Policy'}</h1>
        <article className="card mt-8 whitespace-pre-wrap p-6 leading-8 text-slate-700">
          {terms
            ? (metadata.terms || 'By using this website and registering for Success Africa programs, you agree to provide accurate information and follow event rules. Program terms, refunds and cancellation policies may vary by event.')
            : (metadata.privacy_policy || 'Success Africa collects the information you submit for registration, volunteer applications, partnerships, payment verification and event communication. By registering, you automatically consent to receive event-related SMS messages and Success Africa newsletter updates. Volunteer application details are used to review applications and coordinate program staffing. We protect submitted data and do not sell personal information. You may request access, correction or deletion by contacting the event team.')}
        </article>
      </main>
      <Footer />
    </div>
  );
}

export function CookieSettingsPage() {
  const clear = () => { localStorage.removeItem('success-africa-cookie-consent'); };
  const accept = () => { localStorage.setItem('success-africa-cookie-consent','essential'); };
  return (
    <div>
      <Header />
      <main className="mx-auto max-w-4xl px-5 py-16">
        <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">Your choices</p>
        <h1 className="section-title mt-3">Cookie Settings</h1>
        <div className="card mt-8 p-6">
          <h2 className="text-xl">Essential cookies</h2>
          <p className="mt-2 text-slate-600">Required for secure login, registration and fraud prevention.</p>
          <div className="mt-6 flex gap-3"><button onClick={accept} className="btn btn-primary">Continue with essential cookies</button><button onClick={clear} className="btn btn-outline">Clear Preference</button></div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export function RegistrationModal({ program, settings, onClose }: { program: Program; settings: PaymentSettings; onClose: () => void }) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [method, setMethod] = useState<'MOMO_API' | 'MOMO_FALLBACK'>('MOMO_API');
  const [transactionId, setTransactionId] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [registration, setRegistration] = useState<Registration | null>(null);
  const [promoCode, setPromoCode] = useState<string>('');
  const [formQuestions, setFormQuestions] = useState<FormQuestion[]>([]);
  const [formQuestionsError, setFormQuestionsError] = useState<string>('');
  const [formQuestionsLoading, setFormQuestionsLoading] = useState<boolean>(true);

  useEffect(() => {
    api<FormQuestion[]>('/api/forms/registration')
      .then(setFormQuestions)
      .catch(error => setFormQuestionsError(errorMessage(error)))
      .finally(() => setFormQuestionsLoading(false));
  }, []);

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
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const body = {
      program_id: program.id,
      full_name: String(form.get('full_name') ?? ''),
      email: String(form.get('email') ?? ''),
      phone: String(form.get('phone') ?? ''),
      communications_opt_in: true,
      institution: String(form.get('institution') ?? ''),
      level_or_role: String(form.get('level_or_role') ?? ''),
      promo_code: promoCode,
      payment_method: program.is_paid ? method : 'FREE',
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
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-3">
      <div className="max-h-[94vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div><p className="text-xs font-black text-amber-600">REGISTER FOR</p><h3 className="font-black">{program.title}</h3></div>
          <button onClick={onClose}><X /></button>
        </div>
        <div className="p-5">
          {step === 1 && (
            <form onSubmit={submit} className="grid gap-3">
              <input className="input" name="full_name" placeholder="Full name" required />
              <input className="input" name="phone" placeholder="MoMo / phone number" required />
              <input className="input" name="email" type="email" placeholder="Email address" required />
              {formQuestionsError && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{formQuestionsError}</div>}
              <CustomQuestionFields fields={formQuestions} />
              {program.is_paid && <input className="input" value={promoCode} onChange={event => setPromoCode(event.target.value.toUpperCase())} placeholder="Promo code (optional)" />}
              {program.is_paid && (
                <>
                  <p className="mt-2 text-sm font-bold">Choose payment method</p>
                  <div className="grid grid-cols-2 gap-2">
                    {settings.momo_api_enabled !== false && (
                      <button type="button" onClick={() => setMethod('MOMO_API')} className={`rounded-xl border p-3 text-left ${method === 'MOMO_API' ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200'}`}><b>Instant MoMo</b><div className="text-xs">STK Push prompt</div></button>
                    )}
                    {settings.fallback_enabled !== false && (
                      <button type="button" onClick={() => setMethod('MOMO_FALLBACK')} className={`rounded-xl border p-3 text-left ${method === 'MOMO_FALLBACK' ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200'}`}><b>Official Number</b><div className="text-xs">Manual transfer</div></button>
                    )}
                  </div>
                </>
              )}
              {program.is_paid && method === 'MOMO_FALLBACK' && (
                <div className="rounded-xl bg-amber-50 p-4 text-sm">
                  <b>{settings.fallback_account_name || 'Success Africa / LEC Group'}</b>
                  <div className="mt-2 text-2xl font-black">{settings.fallback_number || '024 504 0255'}</div>
                  <div>Amount: <b>GHS {Number(program.price_ghs).toFixed(2)}</b></div>
                  <button type="button" onClick={() => navigator.clipboard?.writeText(settings.fallback_number || '0245040255')} className="btn btn-outline mt-3 py-2"><Copy size={15}/> Copy number</button>
                  <input className="input mt-3" value={transactionId} onChange={event => setTransactionId(event.target.value)} placeholder="MoMo Transaction ID" required />
                </div>
              )}
              {error && <div className="rounded-lg bg-red-50 p-3 text-sm font-bold text-red-700">{error}</div>}
              <button disabled={busy || formQuestionsLoading || Boolean(formQuestionsError)} className="btn btn-primary">{busy ? 'Processing...' : formQuestionsLoading ? 'Loading form...' : 'Continue to Registration'} <ArrowRight size={16}/></button>
            </form>
          )}
          {step === 2 && (
            <div className="py-10 text-center">
              <div className="mx-auto h-14 w-14 animate-spin rounded-full border-4 border-emerald-100 border-t-emerald-700" />
              <h3 className="mt-5 text-xl font-black">Waiting for MoMo PIN approval...</h3>
              <p className="mt-2 text-sm text-slate-500">Do not close this window.</p>
              <button onClick={() => setStep(1)} className="btn btn-outline mt-5">Switch to Official Number</button>
            </div>
          )}
          {step === 3 && registration && (
            <div className="text-center">
              <div className={`mx-auto grid h-14 w-14 place-items-center rounded-full ${['FREE','PAID'].includes(registration.payment_status) ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}><CheckCircle2 /></div>
              <h3 className="mt-3 text-2xl font-black">{['FREE','PAID'].includes(registration.payment_status) ? 'Registration Confirmed' : 'Pending Verification'}</h3>
              <p className="mt-1 text-sm text-slate-500">{program.title}</p>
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function PartnerSection() {
  const [sent, setSent] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>('');
  const [submitBusy, setSubmitBusy] = useState<boolean>(false);
  const [pageSettings, setPageSettings] = useState<PageSettings>({});
  const [formQuestions, setFormQuestions] = useState<FormQuestion[]>([]);
  const [questionsError, setQuestionsError] = useState<string>('');
  const [questionsLoading, setQuestionsLoading] = useState<boolean>(true);
  useEffect(() => {
    api<PageSettings>('/api/settings/pages').then(setPageSettings).catch(console.error);
    api<FormQuestion[]>('/api/forms/partner')
      .then(setFormQuestions)
      .catch(error => setQuestionsError(errorMessage(error)))
      .finally(() => setQuestionsLoading(false));
  }, []);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError('');
    setSubmitBusy(true);
    const form = new FormData(event.currentTarget);
    const formElement = event.currentTarget;
    const body: PartnerInquiryInput = {
      organization_name: String(form.get('organization_name') ?? ''),
      contact_person: String(form.get('contact_person') ?? ''),
      email: String(form.get('email') ?? ''),
      phone: String(form.get('phone') ?? ''),
      interest_type: String(form.get('interest_type') ?? ''),
      message: String(form.get('message') ?? ''),
      custom_answers: collectCustomAnswers(form, formQuestions)
    };
    try {
      await api<{ ok: boolean }>('/api/partners', { method: 'POST', body: JSON.stringify(body) });
      setSent(true);
      formElement.reset();
    } catch (error: unknown) {
      setSubmitError(errorMessage(error));
    } finally {
      setSubmitBusy(false);
    }
  };
  return (
    <section id="partner" className="partner-section py-20">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 md:grid-cols-2">
        <div className="flex flex-col justify-center">
          <div className="badge border border-[#f2c94c]/50 text-[#f2c94c]"><Landmark size={14}/> Partnerships</div>
          <h2 className="section-title mt-5 !text-white">{pageSettings.partner_heading || 'Create impact with your organization.'}</h2>
          <p className="mt-5 max-w-lg text-lg leading-8 text-white/75">{pageSettings.partner_intro || 'Sponsor a summit, co-host a masterclass, or bring Success Africa to your university campus.'}</p>
          <img
            src="/images/impact.png"
            alt="Success Africa participant testimonial"
            className="mt-7 h-auto w-full max-w-sm rounded-2xl object-contain"
          />
        </div>
        <form onSubmit={submit} className="card grid gap-3 p-6">
          {sent && <div className="rounded-lg bg-emerald-50 p-3 text-sm font-bold text-emerald-800">Thank you. Our partnerships team will contact you.</div>}
          <input className="input" name="organization_name" placeholder="Organization name" required />
          <div className="grid gap-3 md:grid-cols-2"><input className="input" name="contact_person" placeholder="Contact person" required /><input className="input" name="email" type="email" placeholder="Work email" required /></div>
          <div className="grid gap-3 md:grid-cols-2"><input className="input" name="phone" placeholder="Phone number" required /><select className="input" name="interest_type" required>{(pageSettings.partner_offerings?.length ? pageSettings.partner_offerings : ['Corporate Summit Sponsorship','Masterclass Co-Hosting','University / Campus Host']).map(option => <option key={option}>{option}</option>)}</select></div>
          <textarea className="input" name="message" placeholder="Tell us how you would like to partner" rows={3} />
          {questionsError && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{questionsError}</div>}
          {submitError && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{submitError}</div>}
          <CustomQuestionFields fields={formQuestions} />
          <button disabled={submitBusy || questionsLoading || Boolean(questionsError)} className="btn btn-primary">{submitBusy ? 'Sending...' : questionsLoading ? 'Loading form...' : 'Send Partnership Inquiry'} <Send size={16}/></button>
        </form>
      </div>
    </section>
  );
}

export function PublicPageContentBlocks({ content, settings, pageKey, agenda, speakers }: {
  content: PublicPageContent;
  settings: PageSettings;
  pageKey: 'home' | 'programs' | 'program_detail';
  agenda?: ProgramAgendaItem[];
  speakers?: ContentSpeaker[];
}) {
  const agendaRows = agenda
    ? agenda.map(item => ({ id: item.id, time: item.time_label, title: item.title, extra: [item.speaker_name, item.description].filter(Boolean).join(' · ') }))
    : (content.itinerary || []).map(item => ({ id: item.id, time: [item.date_label, item.time_label].filter(Boolean).join(' · '), title: item.title, extra: item.venue || '' }));
  const speakerRows = speakers?.length ? speakers : content.speakers || [];
  const settingsMap = settings as Record<string, unknown>;
  const setting = (suffix: 'heading' | 'description' | 'button_text' | 'button_url', fallback: string) => {
    const value = settingsMap[`${pageKey}_cta_${suffix}`];
    return typeof value === 'string' && value.trim() ? value : fallback;
  };
  const ctaUrl = setting('button_url', pageKey === 'programs' ? '/partner/' : '/programs/');
  const safeCtaUrl = ctaUrl.startsWith('/') && !ctaUrl.startsWith('//')
    || /^https?:\/\//i.test(ctaUrl)
    || /^mailto:/i.test(ctaUrl)
    ? ctaUrl
    : '/programs/';

  return (
    <>
      {agendaRows.length > 0 && (
        <section className="bg-[#edf4f1] py-16">
          <div className="mx-auto max-w-7xl px-5">
            <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">Plan your experience</p>
            <h2 className="section-title mt-3">{agenda ? 'Event Agenda' : 'Event Schedule'}</h2>
            <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {agendaRows.map(item => <article key={item.id} className="card p-5">
                {item.time && <div className="text-sm font-black text-[#a47a10]">{item.time}</div>}
                <h3 className="mt-2 text-xl">{item.title}</h3>
                {item.extra && <p className="mt-3 text-sm text-slate-600">{item.extra}</p>}
              </article>)}
            </div>
          </div>
        </section>
      )}
      {speakerRows.length > 0 && (
        <section className="mx-auto max-w-7xl px-5 py-16">
          <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">Learn from experience</p>
          <h2 className="section-title mt-3">Featured Speakers</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {speakerRows.map(speaker => <article key={speaker.id} className="card overflow-hidden">
              {speaker.photo_url && <img src={speaker.photo_url} alt={speaker.name} className="h-52 w-full object-cover" />}
              <div className="p-5">
                <h3 className="text-xl font-black text-emerald-950">{speaker.name}</h3>
                {(speaker.role || speaker.organization) && <p className="mt-1 text-sm text-slate-500">{[speaker.role, speaker.organization].filter(Boolean).join(' · ')}</p>}
                {speaker.topic && <p className="mt-3 text-sm font-bold text-emerald-800">{speaker.topic}</p>}
                {speaker.bio && <p className="mt-3 text-sm leading-6 text-slate-600">{speaker.bio}</p>}
              </div>
            </article>)}
          </div>
        </section>
      )}
      {content.impactStats && content.impactStats.length > 0 && (
        <section className="emerald py-16 text-white">
          <div className="mx-auto max-w-7xl px-5">
            <p className="text-xs font-black uppercase tracking-[.25em] text-[#f2c94c]">Impact so far</p>
            <h2 className="section-title mt-3 !text-white">Creating measurable change</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {content.impactStats.map(stat => <div key={stat.id} className="rounded-2xl border border-white/15 bg-white/10 p-6">
                <div className="display-font text-5xl text-[#f2c94c]">{stat.value}</div><div className="mt-2 text-sm text-white/70">{stat.label}</div>
              </div>)}
            </div>
          </div>
        </section>
      )}
      {content.testimonials && content.testimonials.length > 0 && (
        <section className="mx-auto max-w-7xl px-5 py-16">
          <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">The impact is real</p>
          <h2 className="section-title mt-3">Participant Stories</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {content.testimonials.map(item => <article key={item.id} className="card p-6">
              {item.photo_url && <img src={item.photo_url} alt="" className="h-16 w-16 rounded-full object-cover" />}
              <blockquote className="mt-4 text-lg leading-8 text-slate-700">“{item.quote}”</blockquote>
              <div className="mt-5 font-black text-emerald-950">{item.person_name}</div>
              {item.person_role && <div className="text-sm text-slate-500">{item.person_role}</div>}
            </article>)}
          </div>
        </section>
      )}
      {content.media && content.media.length > 0 && (
        <section className="bg-white py-16">
          <div className="mx-auto max-w-7xl px-5">
            <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">Moments</p>
            <h2 className="section-title mt-3">Past Events</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {content.media.map(item => <figure key={item.id} className="group overflow-hidden rounded-2xl bg-slate-100">
                <img src={item.image_url} alt={item.title || item.caption || 'Success Africa event'} className="h-64 w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
                {(item.title || item.caption) && <figcaption className="p-4"><b>{item.title}</b>{item.caption && <div className="mt-1 text-sm text-slate-500">{item.caption}</div>}</figcaption>}
              </figure>)}
            </div>
          </div>
        </section>
      )}
      {content.sponsors && content.sponsors.length > 0 && (
        <section className="bg-[#f7f8f6] py-14">
          <div className="mx-auto max-w-7xl px-5 text-center">
            <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">With gratitude</p>
            <h2 className="section-title mt-3">Our Partners</h2>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-5">
              {content.sponsors.map(sponsor => {
                const logo = <div className="grid min-h-24 min-w-40 place-items-center rounded-2xl border border-slate-200 bg-white p-5">
                  <img src={sponsor.logo_url} alt={`${sponsor.name} logo`} className="max-h-14 max-w-44 object-contain" />
                  <span className="mt-2 text-xs font-bold text-slate-500">{sponsor.name}{sponsor.tier ? ` · ${sponsor.tier}` : ''}</span>
                </div>;
                return sponsor.website_url
                  ? <a key={sponsor.id} href={sponsor.website_url} target="_blank" rel="noopener noreferrer" aria-label={`Visit ${sponsor.name}`}>{logo}</a>
                  : <div key={sponsor.id}>{logo}</div>;
              })}
            </div>
          </div>
        </section>
      )}
      {content.faqs && content.faqs.length > 0 && (
        <section className="mx-auto max-w-4xl px-5 py-16">
          <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">Need to know</p>
          <h2 className="section-title mt-3">Frequently Asked Questions</h2>
          <div className="mt-8 grid gap-3">
            {content.faqs.map(faq => <details key={faq.id} className="card p-5">
              <summary className="cursor-pointer text-lg font-bold text-emerald-950">{faq.question}</summary>
              <p className="mt-3 leading-7 text-slate-600">{faq.answer}</p>
            </details>)}
          </div>
        </section>
      )}
      <section className="emerald py-14 text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-5 px-5 md:flex-row md:items-center">
          <div>
            <h2 className="section-title !text-white">{setting('heading', pageKey === 'programs' ? 'Bring an experience to your campus' : 'Make your next move count')}</h2>
            <p className="mt-3 max-w-2xl text-white/75">{setting('description', 'Join a community building confidence, leadership and practical skills across Africa.')}</p>
          </div>
          <a className="btn btn-gold shrink-0" href={safeCtaUrl}>
            {setting('button_text', pageKey === 'programs' ? 'Partner With Us' : 'Explore Programs')} <ArrowRight size={17}/>
          </a>
        </div>
      </section>
    </>
  );
}

export function googleCalendarUrl(program: Program): string | null {
  if (!program.start_date) return null;
  const start = new Date(program.start_date);
  if (Number.isNaN(start.getTime())) return null;
  const end = program.end_date ? new Date(program.end_date) : new Date(start.getTime() + 2 * 60 * 60 * 1000);
  if (Number.isNaN(end.getTime()) || end <= start) return null;
  const format = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const location = [program.venue, program.city].filter(Boolean).join(', ');
  const url = new URL('https://calendar.google.com/calendar/render');
  url.searchParams.set('action', 'TEMPLATE');
  url.searchParams.set('text', program.title);
  url.searchParams.set('dates', `${format(start)}/${format(end)}`);
  if (location) url.searchParams.set('location', location);
  if (program.description) url.searchParams.set('details', program.description);
  return url.href;
}

export function directionsUrl(program: Program): string | null {
  const location = [program.venue, program.city].filter(Boolean).join(', ');
  return location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}` : null;
}

export function PublicPortal() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [settings, setSettings] = useState<PaymentSettings>({});
  const [filter, setFilter] = useState<'ALL' | ProgramType>('ALL');
  const [search, setSearch] = useState<string>('');
  const [selected, setSelected] = useState<Program | null>(null);
  const [pageSettings, setPageSettings] = useState<PageSettings>({});
  const [content, setContent] = useState<PublicPageContent>({});
  useEffect(() => {
    api<Program[]>('/api/programs').then(setPrograms).catch(console.error);
    api<PaymentSettings>('/api/settings/payment').then(setSettings).catch(console.error);
    api<PageSettings>('/api/settings/pages').then(setPageSettings).catch(console.error);
    api<PublicPageContent>('/api/content/home').then(setContent).catch(console.error);
  }, []);
  const shown = programs.filter(program => {
    const matchesType = filter === 'ALL' || (filter === 'SUMMIT' ? program.type === 'SUMMIT' : program.type === 'MASTERCLASS');
    const term = search.trim().toLocaleLowerCase();
    const matchesSearch = !term || [program.title, program.description, program.venue, program.city, program.category].some(value => value?.toLocaleLowerCase().includes(term));
    return matchesType && matchesSearch;
  });
  return (
    <div>
      <Header />
      <section className="hero-section home-hero text-white">
        <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-12 px-5 py-18 md:grid-cols-[1.35fr_.65fr] md:py-24">
          <div>
            <div className="hero-kicker">{pageSettings.home_kicker || '17+ years of empowerment across Africa'}</div>
            <h1 className="hero-title mt-7">{pageSettings.home_title || 'Inspiring Greatness'}</h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-white/78">{pageSettings.home_description || 'Practical lessons, career insight and transformative mentorship from people with success stories.'}</p>
            <div className="mt-9 flex flex-wrap gap-3"><a href="/programs/" className="btn btn-gold">Explore Programs <ArrowRight size={18}/></a><a href="/partner/" className="btn border border-white/35 text-white">Become a Partner</a></div>
          </div>
          <div className="impact-panel grid grid-cols-2">
            {[['17+','Years'],['10K+','Young Leaders'],['10+','Regions'],['2027','Next Edition']].map(([number,label]) => (
              <div key={label} className="impact-stat">
                <div className="display-font text-4xl text-[#f2c94c]">{number}</div>
                <div className="mt-2 text-sm font-bold text-white/70">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section id="programs" className="mx-auto max-w-7xl px-5 py-16">
        <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div><p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">Discover &amp; Register</p><h2 className="section-title mt-3">Upcoming Experiences</h2></div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative block w-full sm:max-w-xs"><Search size={17} className="absolute left-3 top-3 text-slate-400" /><span className="sr-only">Search programs</span><input className="input pl-10" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search experiences" /></label>
            <div className="flex flex-wrap gap-2">{([['ALL','All Programs'],['SUMMIT','Campus Summits'],['MASTERCLASS','Masterclasses']] as const).map(([value,label]) => <button key={value} onClick={() => setFilter(value)} className={`rounded-full px-4 py-2 text-sm font-bold ${filter === value ? 'emerald text-white' : 'border border-[#d5dad5] bg-white text-slate-600'}`}>{label}</button>)}</div>
          </div>
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {shown.map(program => {
            const remaining = Number(program.remaining_seats || 0);
            const percent = program.capacity ? Math.max(8, Math.min(100, ((program.capacity - remaining) / program.capacity) * 100)) : 0;
            return (
              <article
                key={program.id}
                className="card program-card"
                role="link"
                tabIndex={0}
                aria-label={`View details for ${program.title}`}
                onClick={event => {
                  if ((event.target as HTMLElement).closest('a, button')) return;
                  window.location.href = `/program/?slug=${encodeURIComponent(program.slug)}`;
                }}
                onKeyDown={event => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    window.location.href = `/program/?slug=${encodeURIComponent(program.slug)}`;
                  }
                }}
              >
                <div
                  className="program-art p-5 text-white"
                  style={{
                    backgroundImage: `linear-gradient(180deg, rgba(11,42,32,.08), rgba(11,42,32,.9)), url("${program.banner_url || (program.type === 'SUMMIT' ? '/images/summit-2026.png' : '/images/campus-impact.png')}")`
                  }}
                >
                  <div className="badge absolute right-4 top-4 bg-[#f2c94c] text-[#12372a]">{program.type === 'SUMMIT' ? 'Campus Summit' : 'Masterclass'}</div>
                  <div className="absolute bottom-5 left-5 right-5 display-font text-[1.8rem] leading-[.95] uppercase">{program.title}</div>
                </div>
                <div className="p-5">
                  <div className="mb-3 flex flex-wrap gap-3 text-sm text-slate-500"><span className="flex items-center gap-1"><CalendarDays size={15}/>{program.date_display}</span><span className="flex items-center gap-1"><MapPin size={15}/>{program.city}</span></div>
                  <p className="min-h-12 text-sm text-slate-600">{program.description}</p>
                  <div className="mt-5"><div className="mb-2 flex justify-between text-xs font-bold"><span>{remaining} seats remaining</span><span className={program.is_paid ? 'text-amber-600' : 'text-emerald-700'}>{program.is_paid ? `GHS ${Number(program.price_ghs).toFixed(2)}` : 'FREE'}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${percent}%` }} /></div></div>
                  <div className="mt-5 grid grid-cols-2 gap-2">
                    <a href={`/program/?slug=${encodeURIComponent(program.slug)}`} className="btn btn-outline px-3">Volunteer</a>
                    <button onClick={() => setSelected(program)} className="btn btn-primary px-3">Register <ArrowRight size={17}/></button>
                  </div>
                  {(googleCalendarUrl(program) || directionsUrl(program)) && <div className="mt-3 flex flex-wrap gap-4 text-xs font-bold text-emerald-800">
                    {googleCalendarUrl(program) && <a href={googleCalendarUrl(program)!} target="_blank" rel="noopener noreferrer" className="hover:underline">Add to calendar</a>}
                    {directionsUrl(program) && <a href={directionsUrl(program)!} target="_blank" rel="noopener noreferrer" className="hover:underline">Get directions</a>}
                  </div>}
                </div>
              </article>
            );
          })}
        </div>
      </section>
      <PublicPageContentBlocks content={content} settings={pageSettings} pageKey="home" />
      <Footer />
      {selected && <RegistrationModal program={selected} settings={settings} onClose={() => setSelected(null)} />}
    </div>
  );
}

export function ProgramsPage({ masterclasses = false }: { masterclasses?: boolean }) {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [settings, setSettings] = useState<PaymentSettings>({});
  const [selected, setSelected] = useState<Program | null>(null);
  const [search, setSearch] = useState<string>('');
  const [pageSettings, setPageSettings] = useState<PageSettings>({});
  const [content, setContent] = useState<PublicPageContent>({});

  useEffect(() => {
    api<Program[]>('/api/programs').then(setPrograms).catch(console.error);
    api<PaymentSettings>('/api/settings/payment').then(setSettings).catch(console.error);
    api<PageSettings>('/api/settings/pages').then(setPageSettings).catch(console.error);
    if (!masterclasses) api<PublicPageContent>('/api/content/home').then(setContent).catch(console.error);
  }, [masterclasses]);

  const shown = programs.filter(program => {
    const matchesType = masterclasses ? program.type === 'MASTERCLASS' : program.type === 'SUMMIT';
    const term = search.trim().toLocaleLowerCase();
    const matchesSearch = !term || [program.title, program.description, program.venue, program.city, program.category].some(value => value?.toLocaleLowerCase().includes(term));
    return matchesType && matchesSearch;
  });

  return (
    <div>
      <Header />
      <section className={masterclasses ? 'hero-section masterclasses-hero text-white' : 'hero-section programs-hero text-white'}>
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-16 md:py-20">
          <p className="hero-kicker">{masterclasses ? (pageSettings.masterclasses_kicker || 'Practical training') : (pageSettings.programs_kicker || 'Across Ghana')}</p>
          <h1 className="hero-title mt-6">{masterclasses ? (pageSettings.masterclasses_title || 'LEC Masterclasses') : (pageSettings.programs_title || 'Campus Summits')}</h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-white/75">
            {masterclasses
              ? (pageSettings.masterclasses_description || 'Build practical leadership, career and financial skills through expert-led hands-on learning.')
              : (pageSettings.programs_description || 'Join transformative campus experiences designed to inspire purpose, leadership and action.')}
          </p>
        </div>
      </section>
      <main className="mx-auto max-w-7xl px-5 py-16">
        <div className="mb-8">
          <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">Discover &amp; Register</p>
          <h2 className="section-title mt-3">{masterclasses ? 'Available Masterclasses' : 'Upcoming Campus Programs'}</h2>
          <label className="relative mt-5 block max-w-md"><Search size={17} className="absolute left-3 top-3 text-slate-400" /><span className="sr-only">Search programs</span><input className="input pl-10" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by name, location or topic" /></label>
        </div>
        {shown.length === 0 ? (
          <div className="card p-8 text-center text-slate-600">{search ? 'No programs match your search. Try another name, location, or topic.' : 'No open programs are currently available.'}</div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {shown.map(program => {
              const remaining = Number(program.remaining_seats || 0);
              const percent = program.capacity ? Math.max(8, Math.min(100, ((program.capacity - remaining) / program.capacity) * 100)) : 0;
              return (
                <article
                  key={program.id}
                  className="card program-card"
                  role="link"
                  tabIndex={0}
                  aria-label={`View details for ${program.title}`}
                  onClick={event => {
                    if ((event.target as HTMLElement).closest('a, button')) return;
                    window.location.href = `/program/?slug=${encodeURIComponent(program.slug)}`;
                  }}
                  onKeyDown={event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      window.location.href = `/program/?slug=${encodeURIComponent(program.slug)}`;
                    }
                  }}
                >
                  <div
                    className="program-art p-5 text-white"
                    style={{ backgroundImage: `linear-gradient(180deg, rgba(11,42,32,.08), rgba(11,42,32,.9)), url("${program.banner_url || (masterclasses ? '/images/campus-impact.png' : '/images/summit-2026.png')}")` }}
                  >
                    <div className="badge absolute right-4 top-4 bg-[#f2c94c] text-[#12372a]">{program.type === 'SUMMIT' ? 'Campus Summit' : 'Masterclass'}</div>
                    <div className="absolute bottom-5 left-5 right-5 display-font text-[1.8rem] leading-[.95] uppercase">{program.title}</div>
                  </div>
                  <div className="p-5">
                    <div className="mb-3 flex flex-wrap gap-3 text-sm text-slate-500">
                      <span className="flex items-center gap-1"><CalendarDays size={15}/>{program.date_display}</span>
                      <span className="flex items-center gap-1"><MapPin size={15}/>{program.city}</span>
                    </div>
                    <p className="min-h-12 text-sm text-slate-600">{program.description}</p>
                    <div className="mt-5">
                      <div className="mb-2 flex justify-between text-xs font-bold">
                        <span>{remaining} seats remaining</span>
                        <span className={program.is_paid ? 'text-amber-600' : 'text-emerald-700'}>{program.is_paid ? `GHS ${Number(program.price_ghs).toFixed(2)}` : 'FREE'}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${percent}%` }} /></div>
                    </div>
                    <div className="mt-5 grid grid-cols-2 gap-2">
                      <a href={`/program/?slug=${encodeURIComponent(program.slug)}`} className="btn btn-outline px-3">Volunteer</a>
                      <button onClick={() => setSelected(program)} className="btn btn-primary px-3">Register <ArrowRight size={17}/></button>
                    </div>
                    {(googleCalendarUrl(program) || directionsUrl(program)) && <div className="mt-3 flex flex-wrap gap-4 text-xs font-bold text-emerald-800">
                      {googleCalendarUrl(program) && <a href={googleCalendarUrl(program)!} target="_blank" rel="noopener noreferrer" className="hover:underline">Add to calendar</a>}
                      {directionsUrl(program) && <a href={directionsUrl(program)!} target="_blank" rel="noopener noreferrer" className="hover:underline">Get directions</a>}
                    </div>}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
      {!masterclasses && <PublicPageContentBlocks content={content} settings={pageSettings} pageKey="programs" />}
      <Footer />
      {selected && <RegistrationModal program={selected} settings={settings} onClose={() => setSelected(null)} />}
    </div>
  );
}

export function PartnerPage() {
  const [pageSettings, setPageSettings] = useState<PageSettings>({});
  useEffect(() => {
    api<PageSettings>('/api/settings/pages').then(setPageSettings).catch(console.error);
  }, []);
  return (
    <div>
      <Header />
      <section className="hero-section partner-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-16 md:py-20">
          <p className="hero-kicker">{pageSettings.partner_kicker || 'Sponsorship & partnerships'}</p>
          <h1 className="hero-title mt-6">{pageSettings.partner_title || 'Partner With Us'}</h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-white/75">{pageSettings.partner_description || 'Support a movement that inspires African youth, strengthens campuses and creates lasting impact.'}</p>
        </div>
      </section>
      <PartnerSection />
      <Footer />
    </div>
  );
}
