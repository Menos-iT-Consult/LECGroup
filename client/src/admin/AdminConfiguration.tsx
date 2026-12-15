import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Send } from 'lucide-react';
import { ImagePicker } from '../components/ImagePicker';
import { api, errorMessage } from '../lib/api';
import type { PaymentSettings, Program } from '../types';
import { MessageVariableButtons } from './MessageVariableButtons';

export function MetadataAdmin() {
  const [metadata, setMetadata] = useState<Record<string, unknown>>({});
  useEffect(() => { api<Record<string, unknown>>('/api/metadata').then(setMetadata).catch(console.error); }, []);
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await api('/api/admin/metadata',{method:'PUT',body:JSON.stringify({title:String(form.get('title')||''),description:String(form.get('description')||''),og_image:String(form.get('og_image')||''),privacy_policy:String(form.get('privacy_policy')||''),terms:String(form.get('terms')||''),cookie_consent:true})});
  };
  return <form onSubmit={save} className="card mt-5 grid gap-3 p-5"><input className="input" name="title" defaultValue={String(metadata.title||'')} placeholder="SEO title" /><textarea className="input" name="description" defaultValue={String(metadata.description||'')} placeholder="SEO description" rows={3} /><ImagePicker name="og_image" label="Social sharing image" defaultValue={String(metadata.og_image||'')} /><textarea className="input" name="privacy_policy" defaultValue={String(metadata.privacy_policy||'')} placeholder="Privacy policy" rows={5} /><textarea className="input" name="terms" defaultValue={String(metadata.terms||'')} placeholder="Terms of use" rows={5} /><button className="btn btn-primary">Save SEO &amp; Policies</button></form>;
}

export function SettingsAdmin({ settings, refresh }: { settings: PaymentSettings; refresh: () => void }) {
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data: PaymentSettings = {
      momo_api_enabled: form.has('momo_api_enabled'),
      fallback_enabled: form.has('fallback_enabled'),
      fallback_number: String(form.get('fallback_number') ?? ''),
      fallback_account_name: String(form.get('fallback_account_name') ?? ''),
      fallback_instructions: String(form.get('fallback_instructions') ?? '')
    };
    await api<PaymentSettings>('/api/admin/settings/payment', { method: 'PUT', body: JSON.stringify(data) });
    refresh();
  };
  return (
    <form onSubmit={save} className="card mt-5 grid max-w-3xl gap-4 p-5">
      <label className="flex items-center justify-between rounded-lg border p-4">
        <span><b>MTN MoMo API / STK Push</b><div className="text-sm text-slate-500">Enable instant payment prompts</div></span>
        <input name="momo_api_enabled" type="checkbox" defaultChecked={settings.momo_api_enabled} />
      </label>
      <label className="flex items-center justify-between rounded-lg border p-4">
        <span><b>Official Number Fallback</b><div className="text-sm text-slate-500">Allow manual transfer verification</div></span>
        <input name="fallback_enabled" type="checkbox" defaultChecked={settings.fallback_enabled} />
      </label>
      <div className="grid gap-3 md:grid-cols-2">
        <input className="input" name="fallback_number" defaultValue={settings.fallback_number} placeholder="Official MoMo number" />
        <input className="input" name="fallback_account_name" defaultValue={settings.fallback_account_name} placeholder="Account name" />
      </div>
      <textarea className="input" name="fallback_instructions" defaultValue={settings.fallback_instructions ?? ''} placeholder="Transfer instructions" rows={4} />
      <button className="btn btn-primary">Save Payment Settings</button>
    </form>
  );
}

export function SmsAdmin({ programs }: { programs: Program[] }) {
  const [programId, setProgramId] = useState<string>('');
  const [message, setMessage] = useState<string>('Hi {name}, here is an update about {program}. Your ticket is {ticket_code}.');
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const [done, setDone] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [logs, setLogs] = useState<Array<{ id: string; recipient: string; purpose: string; status: string; error: string | null; created_at: string }>>([]);
  const refreshLogs = () => api<{ sms: typeof logs }>('/api/admin/notifications/logs').then(result => setLogs(result.sms)).catch(error => setError(errorMessage(error)));
  useEffect(() => { void refreshLogs(); }, []);
  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDone('');
    setError('');
    setBusy(true);
    try {
      const result = await api<{ recipients: number; sent: number; skipped: number; failed: number }>('/api/admin/sms/broadcast', { method: 'POST', body: JSON.stringify({ program_id: programId === 'ALL' ? null : programId, message }) });
      setDone(`${result.sent} sent, ${result.skipped} skipped, ${result.failed} failed (${result.recipients} opted-in recipients).`);
      refreshLogs();
    } catch (error: unknown) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-5 grid gap-5">
    <form onSubmit={send} className="card max-w-3xl p-5">
      <select className="input" aria-label="Target program" value={programId} onChange={event => setProgramId(event.target.value)} required>
        <option value="" disabled>Select recipients</option>
        <option value="ALL">All Programs</option>
        {programs.map(program => <option key={program.id} value={program.id}>{program.title}</option>)}
      </select>
      <div className="my-3 text-xs text-slate-500">Only opted-in attendees with confirmed or free registrations are included. All Programs sends once per unique phone number; the latest registration supplies program-specific variables.</div>
      <textarea ref={messageRef} className="input" rows={5} maxLength={500} value={message} onChange={event => setMessage(event.target.value)} required />
      <MessageVariableButtons inputRef={messageRef} onChange={setMessage} />
      <button className="btn btn-primary mt-3" disabled={busy}>{busy ? 'Dispatching...' : <><Send size={16}/> Send SMS Broadcast</>}</button>
      {done && <div className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm font-bold text-emerald-700">{done}</div>}
      {error && <div className="mt-3 rounded-lg bg-red-50 p-3 text-sm font-bold text-red-700" role="alert">{error}</div>}
    </form>
    <section className="card overflow-hidden">
      <h3 className="border-b p-4 text-lg font-black">Recent SMS delivery status</h3>
      {logs.length ? <div className="divide-y">{logs.map(log => <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
        <div><b>{log.recipient}</b><div className="text-xs text-slate-500">{log.purpose} · {new Date(log.created_at).toLocaleString()}</div>{log.error && <div className="mt-1 text-xs text-red-700">{log.error}</div>}</div>
        <span className={`badge ${log.status === 'SENT' ? 'bg-emerald-100 text-emerald-800' : log.status === 'FAILED' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>{log.status}</span>
      </div>)}</div> : <p className="p-4 text-sm text-slate-500">No SMS delivery attempts recorded.</p>}
    </section>
    </div>
  );
}

type EmailBroadcastLog = {
  id: string;
  recipient: string;
  subject: string;
  status: string;
  error: string | null;
  created_at: string;
};

export function EmailAdmin({ programs }: { programs: Program[] }) {
  const [programId, setProgramId] = useState<string>('');
  const [subject, setSubject] = useState('An update from LEC Group');
  const [body, setBody] = useState('Hi {name},\n\nHere is an update about {program}.\n\nLEC Group');
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const [logs, setLogs] = useState<EmailBroadcastLog[] | null>(null);
  const [logsError, setLogsError] = useState('');
  const [busy, setBusy] = useState(false);

  const refreshLogs = async () => {
    try {
      const result = await api<{ emails: EmailBroadcastLog[] }>('/api/admin/notifications/logs');
      setLogs(result.emails);
      setLogsError('');
    } catch (loadError: unknown) {
      setLogsError(errorMessage(loadError));
    }
  };
  useEffect(() => { void refreshLogs(); }, []);

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDone('');
    setError('');
    setBusy(true);
    try {
      const result = await api<{ recipients: number; sent: number; skipped: number; failed: number }>('/api/admin/email/broadcast', {
        method: 'POST',
        body: JSON.stringify({ program_id: programId === 'ALL' ? null : programId, subject, body })
      });
      setDone(`${result.sent} sent, ${result.skipped} skipped, ${result.failed} failed (${result.recipients} opted-in recipients).`);
      void refreshLogs();
    } catch (sendError: unknown) {
      setError(errorMessage(sendError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-5 grid gap-5">
      <form onSubmit={send} className="card max-w-3xl p-5">
        <select className="input" aria-label="Target program" value={programId} onChange={event => setProgramId(event.target.value)} required>
          <option value="" disabled>Select recipients</option>
          <option value="ALL">All Programs</option>
          {programs.map(program => <option key={program.id} value={program.id}>{program.title}</option>)}
        </select>
        <p className="my-3 text-xs text-slate-500">Only opted-in attendees with confirmed or free registrations are included. All Programs sends once per unique email; the latest registration supplies program-specific variables.</p>
        <div className="grid gap-2 text-sm font-bold">
          <label htmlFor="email-broadcast-subject">Email subject</label>
          <input id="email-broadcast-subject" ref={subjectRef} className="input" maxLength={200} value={subject} onChange={event => setSubject(event.target.value)} required />
          <MessageVariableButtons inputRef={subjectRef} onChange={setSubject} />
        </div>
        <div className="mt-4 grid gap-2 text-sm font-bold">
          <label htmlFor="email-broadcast-body">Email message</label>
          <textarea id="email-broadcast-body" ref={bodyRef} className="input" rows={8} maxLength={5000} value={body} onChange={event => setBody(event.target.value)} required />
          <MessageVariableButtons inputRef={bodyRef} onChange={setBody} />
        </div>
        {error && <div className="mt-3 rounded-lg bg-red-50 p-3 text-sm font-bold text-red-700" role="alert">{error}</div>}
        {done && <div className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm font-bold text-emerald-700" role="status">{done}</div>}
        <button className="btn btn-primary mt-3" disabled={busy}>{busy ? 'Sending...' : <><Send size={16} /> Send Email Broadcast</>}</button>
      </form>
      <section className="card overflow-hidden">
        <h3 className="border-b p-4 text-lg font-black">Recent email delivery status</h3>
        {logsError && <p className="p-4 text-sm text-red-700" role="alert">{logsError}</p>}
        {logs === null ? <p className="p-4 text-sm text-slate-500">Loading email delivery attempts...</p> : logs.length ? <div className="divide-y">{logs.map(log => <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
          <div><b>{log.recipient}</b><div className="text-xs text-slate-500">{log.subject} · {new Date(log.created_at).toLocaleString()}</div>{log.error && <div className="mt-1 text-xs text-red-700">{log.error}</div>}</div>
          <span className={`badge ${log.status === 'SENT' ? 'bg-emerald-100 text-emerald-800' : log.status === 'FAILED' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>{log.status}</span>
        </div>)}</div> : <p className="p-4 text-sm text-slate-500">No email delivery attempts recorded.</p>}
      </section>
    </div>
  );
}
