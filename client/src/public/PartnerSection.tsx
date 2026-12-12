import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Landmark, Send } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { FormQuestion, PageSettings, PartnerInquiryInput } from '../types';
import { CustomQuestionFields, collectCustomAnswers } from './CustomQuestionFields';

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
          <img src="/images/impact.png" alt="Success Africa participant testimonial" className="mt-7 h-auto w-full max-w-sm rounded-2xl object-contain" />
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
