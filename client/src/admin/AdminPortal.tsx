import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  CheckCircle2, GraduationCap, Landmark, LockKeyhole, MessageSquareText,
  MonitorCheck, Search, Send, Settings, Ticket, UserCheck, Users, X
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Footer, Header } from '../components/SiteChrome';
import { PasswordInput } from '../components/PasswordInput';
import { api, errorMessage, formatCustomAnswers } from '../lib/api';
import type { DashboardStats, FormQuestion, FormQuestionType, PageSettings, PaymentSettings, Program, Registration, WaitingListEntry } from '../types';
import { AdminAuthLayout, AdminLoadingScreen } from './AdminChrome';

const adminTabs = [
  { id: 'attendees', label: 'Attendees', detail: 'Registrations & verification', Icon: Users },
  { id: 'waitlist', label: 'Waitlist', detail: 'Waiting list entries', Icon: Users },
  { id: 'readiness', label: 'Launch readiness', detail: 'Deployment and service checks', Icon: Settings },
  { id: 'programs', label: 'Programs', detail: 'Programs & masterclasses', Icon: GraduationCap },
  { id: 'pages', label: 'Pages', detail: 'Page content & calls to action', Icon: MonitorCheck },
  { id: 'content', label: 'Speakers & media', detail: 'Site content and media', Icon: MonitorCheck },
  { id: 'partners', label: 'Partner inquiries', detail: 'Sponsorship requests', Icon: Landmark },
  { id: 'forms', label: 'Form builder', detail: 'Registration questions', Icon: MessageSquareText },
  { id: 'refunds', label: 'Refund requests', detail: 'Review refund requests', Icon: Ticket },
  { id: 'promo', label: 'Promo codes', detail: 'Manage discounts', Icon: Ticket },
  { id: 'roles', label: 'Admin roles', detail: 'Manage team access', Icon: Users },
  { id: 'audit', label: 'Audit log', detail: 'Recent admin activity', Icon: Settings },
  { id: 'metadata', label: 'SEO & policies', detail: 'Search and legal content', Icon: MonitorCheck },
  { id: 'settings', label: 'MoMo settings', detail: 'Payment configuration', Icon: Settings },
  { id: 'password', label: 'Change password', detail: 'Update account password', Icon: LockKeyhole },
  { id: 'sms', label: 'SMS broadcast', detail: 'Message delegates', Icon: MessageSquareText }
] as const;

type AdminTab = typeof adminTabs[number]['id'];

export function AdminPortal() {
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [checkingSession, setCheckingSession] = useState<boolean>(true);
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [loginBusy, setLoginBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [tab, setTab] = useState<AdminTab>('attendees');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [settings, setSettings] = useState<PaymentSettings>({});
  const [pageSettings, setPageSettings] = useState<PageSettings>({});
  const [search, setSearch] = useState<string>('');

  useEffect(() => {
    api<{ authenticated: boolean }>('/api/admin/session')
      .then(() => setAuthenticated(true))
      .catch(() => setAuthenticated(false))
      .finally(() => setCheckingSession(false));
  }, []);

  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setLoginBusy(true);
    try {
      await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      setAuthenticated(true);
      setEmail('');
      setPassword('');
    } catch (err: unknown) { setError(errorMessage(err)); }
    finally { setLoginBusy(false); }
  };
  const refresh = () => {
    api<DashboardStats>('/api/admin/dashboard')
      .then(setStats)
      .catch(error => {
        if (error instanceof Error && error.message === 'Admin authentication required' || error instanceof Error && error.message === 'Invalid or expired session') {
          setAuthenticated(false);
        }
        console.error(error);
      });
    api<Registration[]>('/api/admin/registrations')
      .then(setRegistrations)
      .catch(error => {
        if (error instanceof Error && (error.message === 'Admin authentication required' || error.message === 'Invalid or expired session')) {
          setAuthenticated(false);
        }
        console.error(error);
      });
  };
  useEffect(() => {
    if (!authenticated) return;
    refresh();
    api<Program[]>('/api/programs').then(setPrograms).catch(console.error);
    api<PaymentSettings>('/api/settings/payment').then(setSettings).catch(console.error);
    api<PageSettings>('/api/settings/pages').then(setPageSettings).catch(console.error);
  }, [authenticated]);

  if (checkingSession) {
    return <AdminLoadingScreen message="Checking administrator access..." />;
  }

  if (!authenticated) {
    return (
      <AdminAuthLayout
        eyebrow="ADMINISTRATOR ACCESS"
        headline="The work behind the movement."
        description="A focused workspace for the programs, people and details that bring Success Africa Summit to life."
        formTitle="Administrator login"
        formDescription="Sign in with your authorized email and password."
        icon={LockKeyhole}
      >
        <form onSubmit={login} className="admin-auth-form">
          {error && <div className="admin-form-error" role="alert">{error}</div>}
          <label>
            <span>Email address</span>
            <input className="input" type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="name@example.com" autoComplete="username" required />
          </label>
          <label>
            <span>Password</span>
            <PasswordInput className="input" value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password" autoComplete="current-password" required />
          </label>
          <button disabled={loginBusy} className="btn btn-primary w-full">
            {loginBusy ? 'Signing in...' : 'Sign in to dashboard'}
          </button>
        </form>
      </AdminAuthLayout>
    );
  }
  const approve = async (id: string) => {
    await api<Registration>(`/api/admin/registrations/${id}/approve-payment`, { method: 'PATCH' });
    refresh();
  };
  const filtered = registrations.filter(registration => `${registration.full_name} ${registration.phone} ${registration.ticket_code} ${registration.title}`.toLowerCase().includes(search.toLowerCase()));
  const activeTab = adminTabs.find(item => item.id === tab) ?? adminTabs[0];
  const dashboardCards: { Icon: LucideIcon; label: string; value: string | number; tone: string }[] = [
    { Icon: Users, label: 'Total registered', value: stats ? stats.total : '—', tone: 'forest' },
    { Icon: Landmark, label: 'Paid revenue', value: stats ? `GHS ${Number(stats.revenue).toLocaleString()}` : '—', tone: 'gold' },
    { Icon: Ticket, label: 'Pending verification', value: stats ? stats.pending : '—', tone: 'orange' },
    { Icon: UserCheck, label: 'Checked in', value: stats ? stats.checked_in : '—', tone: 'blue' }
  ];
  return (
    <div className="admin-dashboard">
      <Header admin />
      <main className="admin-dashboard-main">
        <header className="admin-dashboard-heading">
          <div>
            <p className="admin-overline">SUCCESS AFRICA · OPERATIONS</p>
            <h1>Admin dashboard</h1>
            <p className="admin-dashboard-subtitle">A clear view of your event activity and tools.</p>
          </div>
          <div className="admin-session-badge"><span /> Session active</div>
        </header>
        <div className="admin-metrics">
          {dashboardCards.map(({ Icon, label, value, tone }) => (
            <div key={label} className="admin-metric-card">
              <span className={`admin-metric-icon ${tone}`}><Icon size={19} /></span>
              <div><p>{label}</p><strong>{value}</strong></div>
            </div>
          ))}
        </div>
        {stats && (
          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            <section className="card p-5">
              <h2 className="text-lg font-black text-emerald-950">Registrations · last 14 days</h2>
              {stats.daily?.length ? (
                <div className="mt-5 grid gap-2">
                  {stats.daily.map(day => {
                    const maxCount = Math.max(1, ...stats.daily!.map(item => item.count));
                    const width = day.count ? Math.max(4, day.count / maxCount * 100) : 0;
                    return <div key={day.date} className="grid grid-cols-[4.5rem_1fr_2rem] items-center gap-3 text-xs">
                      <span className="text-slate-500">{new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-700" style={{ width: `${width}%` }} /></div>
                      <span className="text-right font-bold text-slate-700">{day.count}</span>
                    </div>;
                  })}
                </div>
              ) : <p className="mt-3 text-sm text-slate-500">Registration activity will appear here.</p>}
            </section>
            <section className="card p-5">
              <h2 className="text-lg font-black text-emerald-950">Program capacity</h2>
              <div className="mt-4 grid gap-4">
                {(stats.programs || []).map(program => {
                  const fill = program.capacity ? Math.min(100, program.total / program.capacity * 100) : 0;
                  return <div key={program.title}>
                    <div className="flex justify-between gap-3 text-sm"><b className="truncate">{program.title}</b><span className="shrink-0 text-slate-500">{program.total}/{program.capacity}</span></div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-amber-500" style={{ width: `${fill}%` }} /></div>
                    <div className="mt-1 text-xs text-slate-500">GHS {Number(program.paid_revenue).toLocaleString()} paid · {program.checked_in} checked in</div>
                  </div>;
                })}
                {!stats.programs?.length && <p className="text-sm text-slate-500">Create a program to see its capacity.</p>}
              </div>
            </section>
          </div>
        )}
        <div className="admin-workspace">
          <aside className="admin-sidebar">
            <p className="admin-sidebar-label">WORKSPACE</p>
            <nav aria-label="Admin sections">
              {adminTabs.map(({ id, label, Icon }) => (
                <button
                  type="button"
                  key={id}
                  onClick={() => setTab(id)}
                  aria-current={tab === id ? 'page' : undefined}
                  className={`admin-nav-item ${tab === id ? 'active' : ''}`}
                >
                  <Icon size={17} />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          </aside>
          <section className="admin-content">
            <div className="admin-content-heading">
              <div>
                <p className="admin-overline">{activeTab.detail}</p>
                <h2>{activeTab.label}</h2>
              </div>
              {tab === 'attendees' && <span className="admin-result-count">{filtered.length} delegates</span>}
            </div>
        {tab === 'attendees' && (
          <div className="mt-5 card overflow-hidden">
            <div className="flex flex-col justify-between gap-3 border-b p-4 md:flex-row">
              <div className="relative max-w-md"><Search className="absolute left-3 top-3 text-slate-400" size={18}/><input className="input pl-10" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, phone or ticket"/></div>
              <a className="btn btn-outline" href="/api/admin/registrations/export" target="_blank">Export CSV</a>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-4">Delegate</th><th>Program</th><th>Ticket</th><th>Payment</th><th>Check-in</th><th /></tr></thead>
                <tbody>{filtered.map(registration => (
                  <tr key={registration.id} className="border-t">
                    <td className="p-4"><b>{registration.full_name}</b><div className="text-xs text-slate-500">{registration.phone}</div>{registration.communications_opt_in && <div className="mt-1 text-xs font-bold text-emerald-700">Updates opted in</div>}{formatCustomAnswers(registration.custom_answers) && <div className="mt-1 max-w-xs text-xs text-slate-500">{formatCustomAnswers(registration.custom_answers)}</div>}</td>
                    <td>{registration.title}</td><td className="font-mono font-bold">{registration.ticket_code}</td>
                    <td><span className={`badge ${['FREE','PAID'].includes(registration.payment_status) ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{registration.payment_status}</span></td>
                    <td>{registration.checked_in ? <CheckCircle2 className="text-emerald-600" size={18}/> : 'Not checked'}</td>
                    <td className="pr-4">{registration.payment_status === 'PENDING_VERIFY' && <button onClick={() => approve(registration.id)} className="btn btn-gold py-2">Approve</button>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </div>
        )}
        {tab === 'waitlist' && <WaitlistAdmin />}
        {tab === 'readiness' && <ReadinessAdmin />}
        {tab === 'programs' && <ProgramAdmin programs={programs} refresh={() => api<Program[]>('/api/programs').then(setPrograms)} />}
        {tab === 'pages' && <PageSettingsAdmin settings={pageSettings} refresh={() => api<PageSettings>('/api/settings/pages').then(setPageSettings)} />}
        {tab === 'content' && <ContentAdmin programs={programs} />}
        {tab === 'partners' && <PartnerAdmin />}
        {tab === 'forms' && <FormBuilderAdmin />}
        {tab === 'refunds' && <RefundAdmin />}
        {tab === 'promo' && <PromoAdmin />}
        {tab === 'roles' && <RoleAdmin />}
        {tab === 'audit' && <AuditAdmin />}
        {tab === 'metadata' && <MetadataAdmin />}
        {tab === 'settings' && <SettingsAdmin settings={settings} refresh={() => api<PaymentSettings>('/api/settings/payment').then(setSettings)} />}
        {tab === 'password' && <PasswordAdmin />}
        {tab === 'sms' && <SmsAdmin programs={programs} />}
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}

const questionTypes: Array<{ value: FormQuestionType; label: string }> = [
  { value: 'short_text', label: 'Short answer' },
  { value: 'paragraph', label: 'Paragraph' },
  { value: 'email', label: 'Email' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'single_choice', label: 'Multiple choice (one answer)' },
  { value: 'multiple_choice', label: 'Checkboxes (multiple answers)' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'checkbox', label: 'Yes / no checkbox' }
];

function FormBuilderAdmin() {
  const [formKey, setFormKey] = useState<'registration' | 'partner'>('registration');
  const [fields, setFields] = useState<FormQuestion[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [notice, setNotice] = useState<string>('');

  const load = async (key: 'registration' | 'partner') => {
    setLoading(true);
    setError('');
    setNotice('');
    try { setFields(await api<FormQuestion[]>(`/api/forms/${key}`)); }
    catch (err: unknown) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(formKey); }, [formKey]);

  const updateField = (id: string, patch: Partial<FormQuestion>) => {
    setFields(current => current.map(field => field.id === id ? { ...field, ...patch } : field));
  };
  const save = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const saved = await api<FormQuestion[]>(`/api/admin/forms/${formKey}`, {
        method: 'PUT',
        body: JSON.stringify({ fields })
      });
      setFields(saved);
      setNotice('Form questions saved.');
    } catch (err: unknown) { setError(errorMessage(err)); }
    finally { setSaving(false); }
  };
  const addField = () => setFields(current => [...current, {
    id: `question_${crypto.randomUUID()}`,
    label: 'Untitled question',
    type: 'short_text',
    required: false,
    options: []
  }]);

  return (
    <section className="mt-5 grid gap-4">
      <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="text-xl font-black">Form Builder</h2><p className="mt-1 text-sm text-slate-500">Choose what to ask and which answer format to use.</p></div>
        <select className="input max-w-sm" value={formKey} onChange={event => setFormKey(event.target.value as 'registration' | 'partner')}>
          <option value="registration">Program registration</option>
          <option value="partner">Partner / sponsorship inquiry</option>
        </select>
      </div>
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm font-bold text-red-700">{error}</div>}
      {notice && <div className="rounded-lg bg-emerald-50 p-3 text-sm font-bold text-emerald-800">{notice}</div>}
      {loading ? <div className="card p-6 text-slate-500">Loading form questions...</div> : (
        <>
          {fields.map((field, index) => (
            <article key={field.id} className="card grid gap-4 p-5">
              <div className="flex items-start gap-3">
                <span className="mt-3 text-sm font-bold text-slate-400">{index + 1}.</span>
                <div className="grid flex-1 gap-3 md:grid-cols-2">
                  <input className="input" value={field.label} maxLength={160} aria-label="Question label" onChange={event => updateField(field.id, { label: event.target.value })} />
                  <select className="input" value={field.type} aria-label="Answer type" onChange={event => updateField(field.id, { type: event.target.value as FormQuestionType })}>
                    {questionTypes.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}
                  </select>
                </div>
                <button type="button" className="btn btn-outline py-2 text-red-700" aria-label="Remove question" onClick={() => setFields(current => current.filter(item => item.id !== field.id))}><X size={16}/></button>
              </div>
              {['single_choice','multiple_choice','dropdown'].includes(field.type) && (
                <label className="grid gap-2 pl-7 text-sm font-bold">Answer choices, one per line
                  <textarea className="input" rows={3} value={field.options.join('\n')} onChange={event => updateField(field.id, { options: event.target.value.split('\n').map(option => option.trim()).filter(Boolean) })} placeholder={'First option\nSecond option'} />
                </label>
              )}
              <label className="flex items-center gap-2 pl-7 text-sm font-bold"><input type="checkbox" checked={field.required} onChange={event => updateField(field.id, { required: event.target.checked })} />Required</label>
            </article>
          ))}
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-outline" onClick={addField}>Add question</button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}>{saving ? 'Saving...' : 'Save form questions'}</button>
          </div>
        </>
      )}
    </section>
  );
}

function ProgramAdmin({ programs, refresh }: { programs: Program[]; refresh: () => void }) {
  const [open, setOpen] = useState<boolean>(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = {
      title: String(form.get('title') ?? ''),
      slug: String(form.get('slug') ?? ''),
      type: form.get('type') === 'MASTERCLASS' ? 'MASTERCLASS' : 'SUMMIT',
      category: String(form.get('category') ?? ''),
      venue: String(form.get('venue') ?? ''),
      city: String(form.get('city') ?? ''),
      date_display: String(form.get('date_display') ?? ''),
      start_date: form.get('start_date') ? new Date(String(form.get('start_date'))).toISOString() : null,
      end_date: form.get('end_date') ? new Date(String(form.get('end_date'))).toISOString() : null,
      capacity: Number(form.get('capacity')),
      price_ghs: Number(form.get('price_ghs') || 0),
      status: form.get('status') === 'DRAFT' || form.get('status') === 'CLOSED' ? form.get('status') : 'OPEN',
      is_paid: form.get('is_paid') === 'on',
      description: String(form.get('description') ?? ''),
      banner_url: String(form.get('banner_url') ?? ''),
      highlights: String(form.get('highlights') ?? '').split('\n').filter(Boolean)
    };
    await api<Program>('/api/admin/programs', { method: 'POST', body: JSON.stringify(data) });
    setOpen(false);
    refresh();
  };
  return (
    <div className="mt-5">
      <button onClick={() => setOpen(!open)} className="btn btn-primary">{open ? 'Close Form' : 'Publish New Program'}</button>
      {open && (
        <form onSubmit={submit} className="card mt-4 grid gap-3 p-5 md:grid-cols-2">
          <input className="input" name="title" placeholder="Program title" required />
          <input className="input" name="slug" placeholder="url-slug" required />
          <select className="input" name="type"><option>SUMMIT</option><option>MASTERCLASS</option></select>
          <input className="input" name="category" placeholder="Category" />
          <input className="input" name="venue" placeholder="Venue" /><input className="input" name="city" placeholder="City" />
          <input className="input" name="date_display" placeholder="Date display (e.g. 12 August 2027)" /><input className="input" name="capacity" type="number" placeholder="Capacity" required />
          <label className="grid gap-1 text-sm font-bold">Start date &amp; time<input className="input" name="start_date" type="datetime-local" /></label>
          <label className="grid gap-1 text-sm font-bold">End date &amp; time<input className="input" name="end_date" type="datetime-local" /></label>
          <input className="input" name="price_ghs" type="number" step=".01" placeholder="Price GHS" />
          <input className="input md:col-span-2" name="banner_url" placeholder="Program banner image URL" />
          <select className="input" name="status"><option>OPEN</option><option>CLOSED</option><option>DRAFT</option></select>
          <label className="flex items-center gap-2 p-2"><input type="checkbox" name="is_paid"/> Paid program</label>
          <textarea className="input md:col-span-2" name="description" placeholder="Description" />
          <textarea className="input md:col-span-2" name="highlights" placeholder="Highlights, one per line" />
          <button className="btn btn-primary md:col-span-2">Publish Program</button>
        </form>
      )}
      <div className="mt-5 grid gap-3">{programs.map(program => <div key={program.id} className="card flex items-center justify-between p-4"><div><b>{program.title}</b><div className="text-sm text-slate-500">{program.venue} • {program.capacity} seats • {program.status}</div></div><span className="badge bg-emerald-100 text-emerald-700">{program.type}</span></div>)}</div>
    </div>
  );
}

function PageSettingsAdmin({ settings, refresh }: { settings: PageSettings; refresh: () => void }) {
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data: PageSettings = {
      home_kicker: String(form.get('home_kicker') ?? ''),
      home_title: String(form.get('home_title') ?? ''),
      home_description: String(form.get('home_description') ?? ''),
      home_cta_heading: String(form.get('home_cta_heading') ?? ''),
      home_cta_description: String(form.get('home_cta_description') ?? ''),
      home_cta_button_text: String(form.get('home_cta_button_text') ?? ''),
      home_cta_button_url: String(form.get('home_cta_button_url') ?? ''),
      programs_kicker: String(form.get('programs_kicker') ?? ''),
      programs_title: String(form.get('programs_title') ?? ''),
      programs_description: String(form.get('programs_description') ?? ''),
      programs_cta_heading: String(form.get('programs_cta_heading') ?? ''),
      programs_cta_description: String(form.get('programs_cta_description') ?? ''),
      programs_cta_button_text: String(form.get('programs_cta_button_text') ?? ''),
      programs_cta_button_url: String(form.get('programs_cta_button_url') ?? ''),
      program_detail_cta_heading: String(form.get('program_detail_cta_heading') ?? ''),
      program_detail_cta_description: String(form.get('program_detail_cta_description') ?? ''),
      program_detail_cta_button_text: String(form.get('program_detail_cta_button_text') ?? ''),
      program_detail_cta_button_url: String(form.get('program_detail_cta_button_url') ?? ''),
      masterclasses_kicker: String(form.get('masterclasses_kicker') ?? ''),
      masterclasses_title: String(form.get('masterclasses_title') ?? ''),
      masterclasses_description: String(form.get('masterclasses_description') ?? ''),
      partner_kicker: String(form.get('partner_kicker') ?? ''),
      partner_title: String(form.get('partner_title') ?? ''),
      partner_description: String(form.get('partner_description') ?? ''),
      partner_heading: String(form.get('partner_heading') ?? ''),
      partner_intro: String(form.get('partner_intro') ?? ''),
      partner_offerings: String(form.get('partner_offerings') ?? '').split('\n').map(value => value.trim()).filter(Boolean),
      social_facebook: String(form.get('social_facebook') ?? '').trim(),
      social_instagram: String(form.get('social_instagram') ?? '').trim(),
      social_linkedin: String(form.get('social_linkedin') ?? '').trim(),
      social_youtube: String(form.get('social_youtube') ?? '').trim(),
      social_twitter: String(form.get('social_twitter') ?? '').trim(),
      registration_email_subject: String(form.get('registration_email_subject') ?? '').trim(),
      registration_email_body: String(form.get('registration_email_body') ?? '').trim(),
      registration_sms_template: String(form.get('registration_sms_template') ?? '').trim(),
      waitlist_email_subject: String(form.get('waitlist_email_subject') ?? '').trim(),
      waitlist_email_body: String(form.get('waitlist_email_body') ?? '').trim(),
      event_reminder_sms_template: String(form.get('event_reminder_sms_template') ?? '').trim(),
      post_event_sms_template: String(form.get('post_event_sms_template') ?? '').trim()
    };
    await api<PageSettings>('/api/admin/settings/pages', { method: 'PUT', body: JSON.stringify(data) });
    refresh();
  };
  return (
    <form onSubmit={save} className="card mt-5 grid gap-5 p-5">
      <div>
        <h2 className="text-xl font-black text-emerald-950">Home Page</h2>
        <div className="mt-3 grid gap-3">
          <input className="input" name="home_kicker" defaultValue={settings.home_kicker} placeholder="Home kicker" />
          <input className="input" name="home_title" defaultValue={settings.home_title} placeholder="Home heading" />
          <textarea className="input" name="home_description" defaultValue={settings.home_description} placeholder="Home description" rows={3} />
          <div className="grid gap-3 md:grid-cols-2">
            <input className="input" name="home_cta_heading" defaultValue={settings.home_cta_heading} placeholder="Home CTA heading" />
            <input className="input" name="home_cta_button_text" defaultValue={settings.home_cta_button_text} placeholder="Home CTA button text" />
            <textarea className="input" name="home_cta_description" defaultValue={settings.home_cta_description} placeholder="Home CTA description" rows={2} />
            <input className="input" name="home_cta_button_url" defaultValue={settings.home_cta_button_url} placeholder="Home CTA button URL" />
          </div>
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <h2 className="text-xl font-black text-emerald-950">Campus Programs Page</h2>
          <div className="mt-3 grid gap-3">
            <input className="input" name="programs_kicker" defaultValue={settings.programs_kicker} placeholder="Programs kicker" />
            <input className="input" name="programs_title" defaultValue={settings.programs_title} placeholder="Programs heading" />
            <textarea className="input" name="programs_description" defaultValue={settings.programs_description} placeholder="Programs description" rows={3} />
            <input className="input" name="programs_cta_heading" defaultValue={settings.programs_cta_heading} placeholder="Programs CTA heading" />
            <input className="input" name="programs_cta_button_text" defaultValue={settings.programs_cta_button_text} placeholder="Programs CTA button text" />
            <textarea className="input" name="programs_cta_description" defaultValue={settings.programs_cta_description} placeholder="Programs CTA description" rows={2} />
            <input className="input" name="programs_cta_button_url" defaultValue={settings.programs_cta_button_url} placeholder="Programs CTA button URL" />
          </div>
        </div>
        <div>
          <h2 className="text-xl font-black text-emerald-950">Masterclasses Page</h2>
          <div className="mt-3 grid gap-3">
            <input className="input" name="masterclasses_kicker" defaultValue={settings.masterclasses_kicker} placeholder="Masterclasses kicker" />
            <input className="input" name="masterclasses_title" defaultValue={settings.masterclasses_title} placeholder="Masterclasses heading" />
            <textarea className="input" name="masterclasses_description" defaultValue={settings.masterclasses_description} placeholder="Masterclasses description" rows={3} />
          </div>
        </div>
      </div>
      <div>
        <h2 className="text-xl font-black text-emerald-950">Program Detail CTA</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <input className="input" name="program_detail_cta_heading" defaultValue={settings.program_detail_cta_heading} placeholder="Program detail CTA heading" />
          <input className="input" name="program_detail_cta_button_text" defaultValue={settings.program_detail_cta_button_text} placeholder="Program detail CTA button text" />
          <textarea className="input" name="program_detail_cta_description" defaultValue={settings.program_detail_cta_description} placeholder="Program detail CTA description" rows={2} />
          <input className="input" name="program_detail_cta_button_url" defaultValue={settings.program_detail_cta_button_url} placeholder="Program detail CTA button URL" />
        </div>
      </div>
      <div>
        <h2 className="text-xl font-black text-emerald-950">Partner &amp; Sponsorship Page</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <input className="input" name="partner_kicker" defaultValue={settings.partner_kicker} placeholder="Partner page kicker" />
          <input className="input" name="partner_title" defaultValue={settings.partner_title} placeholder="Partner page heading" />
          <input className="input" name="partner_heading" defaultValue={settings.partner_heading} placeholder="Partner form heading" />
          <textarea className="input" name="partner_description" defaultValue={settings.partner_description} placeholder="Partner page description" rows={3} />
          <textarea className="input md:col-span-2" name="partner_intro" defaultValue={settings.partner_intro} placeholder="Partner section introduction" rows={3} />
          <textarea className="input md:col-span-2" name="partner_offerings" defaultValue={(settings.partner_offerings || []).join('\n')} placeholder="Partner options, one per line" rows={4} />
        </div>
      </div>
      <div>
        <h2 className="text-xl font-black text-emerald-950">Footer Social Links</h2>
        <p className="mt-1 text-sm text-slate-600">Add a public profile URL to show its icon in the site footer. Leave a field blank to hide it.</p>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-sm font-bold">Facebook
            <input className="input" type="url" name="social_facebook" defaultValue={settings.social_facebook} placeholder="https://facebook.com/your-page" />
          </label>
          <label className="grid gap-1 text-sm font-bold">Instagram
            <input className="input" type="url" name="social_instagram" defaultValue={settings.social_instagram} placeholder="https://instagram.com/your-account" />
          </label>
          <label className="grid gap-1 text-sm font-bold">LinkedIn
            <input className="input" type="url" name="social_linkedin" defaultValue={settings.social_linkedin} placeholder="https://linkedin.com/company/your-page" />
          </label>
          <label className="grid gap-1 text-sm font-bold">YouTube
            <input className="input" type="url" name="social_youtube" defaultValue={settings.social_youtube} placeholder="https://youtube.com/@your-channel" />
          </label>
          <label className="grid gap-1 text-sm font-bold">X / Twitter
            <input className="input" type="url" name="social_twitter" defaultValue={settings.social_twitter} placeholder="https://x.com/your-account" />
          </label>
        </div>
      </div>
      <div>
        <h2 className="text-xl font-black text-emerald-950">Attendee Message Templates</h2>
        <p className="mt-1 text-sm text-slate-600">Use {`{name}`}, {`{program}`}, {`{ticket_code}`}, {`{date}`}, and {`{venue}`} where supported. Leave a field blank to use the default message.</p>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-sm font-bold">Registration email subject
            <input className="input" name="registration_email_subject" defaultValue={settings.registration_email_subject} maxLength={200} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Registration SMS
            <textarea className="input" name="registration_sms_template" defaultValue={settings.registration_sms_template} rows={3} maxLength={500} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Registration email body
            <textarea className="input" name="registration_email_body" defaultValue={settings.registration_email_body} rows={4} maxLength={5000} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Waitlist email subject
            <input className="input" name="waitlist_email_subject" defaultValue={settings.waitlist_email_subject} maxLength={200} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Waitlist email body
            <textarea className="input" name="waitlist_email_body" defaultValue={settings.waitlist_email_body} rows={4} maxLength={5000} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Pre-event reminder SMS (sent the day before)
            <textarea className="input" name="event_reminder_sms_template" defaultValue={settings.event_reminder_sms_template} rows={3} maxLength={500} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Post-event follow-up SMS
            <textarea className="input" name="post_event_sms_template" defaultValue={settings.post_event_sms_template} rows={3} maxLength={500} />
          </label>
        </div>
      </div>
      <button className="btn btn-primary">Save Page Content</button>
    </form>
  );
}

function PartnerAdmin() {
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
      <tbody>{rows.map(row => <tr key={String(row.id)} className="border-t"><td className="p-4"><b>{String(row.organization_name)}</b><div className="text-xs text-slate-500">{String(row.message || '')}</div>{formatCustomAnswers(row.custom_answers) && <div className="mt-1 max-w-xs text-xs text-slate-500">{formatCustomAnswers(row.custom_answers)}</div>}</td><td>{String(row.contact_person)}<div className="text-xs">{String(row.email)} • {String(row.phone)}</div></td><td>{String(row.interest_type)}</td><td><span className="badge bg-slate-100">{String(row.status)}</span></td><td className="pr-4"><select className="input" value={String(row.status)} onChange={event => update(row.id,event.target.value)}><option>NEW</option><option>CONTACTED</option><option>CLOSED</option></select></td></tr>)}</tbody>
      </table>
    </div>
  );
}

function WaitlistAdmin() {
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

function ReadinessAdmin() {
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

function RefundAdmin() {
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

function PromoAdmin() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const refresh = () => api<Array<Record<string, unknown>>>('/api/admin/promo-codes').then(setRows).catch(console.error);
  useEffect(() => { void refresh(); }, []);
  return (
    <div className="mt-5 grid gap-5">
      <form onSubmit={async event => { event.preventDefault(); const form = new FormData(event.currentTarget); await api('/api/admin/promo-codes',{method:'POST',body:JSON.stringify({code:String(form.get('code')||''),discount_percent:Number(form.get('discount_percent')||0),discount_amount:Number(form.get('discount_amount')||0),valid_until:String(form.get('valid_until')||'')||null,active:true})}); event.currentTarget.reset(); refresh(); }} className="card grid gap-3 p-5 md:grid-cols-2">
        <input className="input" name="code" placeholder="Promo code" required />
        <input className="input" name="valid_until" type="datetime-local" />
        <input className="input" name="discount_percent" type="number" min="0" max="100" placeholder="Discount percent" />
        <input className="input" name="discount_amount" type="number" min="0" step=".01" placeholder="Discount amount GHS" />
        <button className="btn btn-primary md:col-span-2">Create Promo Code</button>
      </form>
      <div className="card">{rows.map(row => <div key={String(row.id)} className="flex items-center justify-between border-b p-4 last:border-0"><b>{String(row.code)}</b><span className="text-sm text-slate-500">{String(row.discount_percent)}% / GHS {String(row.discount_amount)}</span></div>)}</div>
    </div>
  );
}

function RoleAdmin() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const refresh = () => api<Array<Record<string, unknown>>>('/api/admin/roles').then(setRows).catch(console.error);
  useEffect(() => { void refresh(); }, []);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await api('/api/admin/roles',{method:'POST',body:JSON.stringify({email:String(form.get('email')||''),role:String(form.get('role')||'USHER')})});
    event.currentTarget.reset();
    refresh();
  };
  return (
    <div className="mt-5 grid gap-5">
      <p className="text-sm text-slate-600">Active email addresses can sign in with the configured shared admin password.</p>
      <form onSubmit={submit} className="card grid gap-3 p-5 md:grid-cols-[1fr_240px_auto]"><input className="input" name="email" type="email" placeholder="Admin email" required /><select className="input" name="role"><option>SUPER_ADMIN</option><option>PROGRAM_ADMIN</option><option>USHER</option><option>FINANCE</option></select><button className="btn btn-primary">Add Role</button></form>
      <div className="card">{rows.map(row => <div key={String(row.id)} className="flex items-center justify-between border-b p-4 last:border-0"><span>{String(row.email)}</span><span className="badge bg-emerald-100 text-emerald-800">{String(row.role)}</span></div>)}</div>
    </div>
  );
}

function AuditAdmin() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => { api<Array<Record<string, unknown>>>('/api/admin/audit').then(setRows).catch(console.error); }, []);
  return <div className="mt-5 card">{rows.map(row => <div key={String(row.id)} className="border-b p-4 last:border-0"><b>{String(row.action)}</b><div className="text-sm text-slate-500">{String(row.entity_type || '')} • {String(row.actor || 'System')} • {String(row.created_at)}</div></div>)}</div>;
}

type AdminContentType = 'speakers'|'testimonials'|'itinerary_items'|'impact_stats'|'media_items'|'program_agenda'|'faqs'|'sponsors';
const contentEditFields: Record<AdminContentType, Array<{ name: string; label: string; multiline?: boolean }>> = {
  speakers: [{ name: 'name', label: 'Name' }, { name: 'role', label: 'Role' }, { name: 'organization', label: 'Organization' }, { name: 'photo_url', label: 'Photo URL' }, { name: 'bio', label: 'Biography', multiline: true }],
  testimonials: [{ name: 'person_name', label: 'Person name' }, { name: 'person_role', label: 'Role' }, { name: 'photo_url', label: 'Photo URL' }, { name: 'quote', label: 'Quote', multiline: true }],
  itinerary_items: [{ name: 'date_label', label: 'Date / location' }, { name: 'time_label', label: 'Time' }, { name: 'title', label: 'Title' }, { name: 'venue', label: 'Venue' }],
  impact_stats: [{ name: 'value', label: 'Value' }, { name: 'label', label: 'Label' }],
  media_items: [{ name: 'title', label: 'Title' }, { name: 'image_url', label: 'Image URL' }, { name: 'category', label: 'Category' }, { name: 'caption', label: 'Caption', multiline: true }],
  program_agenda: [{ name: 'program_id', label: 'Program' }, { name: 'time_label', label: 'Time' }, { name: 'title', label: 'Title' }, { name: 'speaker_name', label: 'Speaker' }, { name: 'description', label: 'Description', multiline: true }],
  faqs: [{ name: 'question', label: 'Question', multiline: true }, { name: 'answer', label: 'Answer', multiline: true }],
  sponsors: [{ name: 'name', label: 'Sponsor name' }, { name: 'logo_url', label: 'Logo URL' }, { name: 'website_url', label: 'Website URL' }, { name: 'tier', label: 'Sponsor tier' }]
};

function ContentAdmin({ programs }: { programs: Program[] }) {
  const [type, setType] = useState<AdminContentType>('speakers');
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string>('');
  const refresh = () => api<Array<Record<string, unknown>>>(`/api/admin/content/${type}`).then(setRows).catch(console.error);
  useEffect(() => { setEditing(null); void refresh(); },[type]);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {
      ...Object.fromEntries(Array.from(form.entries()).map(([key,value]) => [key,String(value)])),
      published: form.has('published'),
      sort_order: Number(form.get('sort_order') || 0)
    };
    setError('');
    try {
      await api(`/api/admin/content/${type}`,{method:'POST',body:JSON.stringify(body)});
      event.currentTarget.reset();
      refresh();
    } catch (error: unknown) { setError(errorMessage(error)); }
  };
  const saveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {
      ...Object.fromEntries(Array.from(form.entries()).map(([key,value]) => [key,String(value)])),
      published: form.has('published'),
      sort_order: Number(form.get('sort_order') || 0)
    };
    setError('');
    try {
      await api(`/api/admin/content/${type}/${String(editing.id)}`,{method:'PUT',body:JSON.stringify(body)});
      setEditing(null);
      refresh();
    } catch (error: unknown) { setError(errorMessage(error)); }
  };
  const remove = async (id: unknown) => {
    setError('');
    try {
      await api(`/api/admin/content/${type}/${String(id)}`,{method:'DELETE'});
      refresh();
    } catch (error: unknown) { setError(errorMessage(error)); }
  };
  return (
    <div className="mt-5 grid gap-5">
      <div className="flex flex-wrap gap-2">{([['speakers','Speakers'],['program_agenda','Program Agendas'],['testimonials','Testimonials'],['itinerary_items','Itinerary'],['impact_stats','Impact Stats'],['media_items','Gallery'],['faqs','FAQs'],['sponsors','Sponsors']] as const).map(([value,label]) => <button key={value} onClick={() => setType(value)} className={`rounded-full px-4 py-2 text-sm font-bold ${type===value?'emerald text-white':'border bg-white'}`}>{label}</button>)}</div>
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}
      <form onSubmit={submit} className="card grid gap-3 p-5 md:grid-cols-2">
        {type==='speakers' && <><input className="input" name="name" placeholder="Speaker name" required /><input className="input" name="role" placeholder="Role" /><input className="input" name="organization" placeholder="Organization" /><input className="input" name="photo_url" placeholder="Photo URL" /><textarea className="input md:col-span-2" name="bio" placeholder="Biography" /></>}
        {type==='testimonials' && <><input className="input" name="person_name" placeholder="Person name" required /><input className="input" name="person_role" placeholder="Role" /><input className="input" name="photo_url" placeholder="Photo URL" /><textarea className="input md:col-span-2" name="quote" placeholder="Testimonial quote" required /></>}
        {type==='itinerary_items' && <><input className="input" name="date_label" placeholder="Date / location" required /><input className="input" name="time_label" placeholder="Time" /><input className="input" name="title" placeholder="Event title" required /><input className="input" name="venue" placeholder="Venue" /></>}
        {type==='impact_stats' && <><input className="input" name="value" placeholder="Value, e.g. 88%" required /><input className="input" name="label" placeholder="Label" required /></>}
        {type==='media_items' && <><input className="input" name="title" placeholder="Image title" /><input className="input" name="image_url" placeholder="Image URL" required /><input className="input" name="category" placeholder="Category" /><textarea className="input md:col-span-2" name="caption" placeholder="Caption" /></>}
        {type==='program_agenda' && <><select className="input" name="program_id" required defaultValue=""><option value="" disabled>Select a program</option>{programs.map(program => <option key={program.id} value={program.id}>{program.title}</option>)}</select><input className="input" name="time_label" placeholder="Time" /><input className="input" name="title" placeholder="Agenda item" required /><input className="input" name="speaker_name" placeholder="Speaker" /><textarea className="input md:col-span-2" name="description" placeholder="Agenda description" /></>}
        {type==='faqs' && <><input className="input md:col-span-2" name="question" placeholder="Question" required /><textarea className="input md:col-span-2" name="answer" placeholder="Answer" rows={3} required /></>}
        {type==='sponsors' && <><input className="input" name="name" placeholder="Sponsor name" required /><input className="input" name="logo_url" placeholder="Logo URL (absolute or /path)" required /><input className="input" name="website_url" placeholder="Website URL (optional)" /><input className="input" name="tier" placeholder="Sponsor tier (optional)" /></>}
        <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" name="published" defaultChecked />Visible on public site</label>
        <label className="grid gap-1 text-sm font-bold">Display order<input className="input" type="number" name="sort_order" min="0" defaultValue="0" /></label>
        <button className="btn btn-primary md:col-span-2">Add Content</button>
      </form>
      <div className="card divide-y">{rows.map(row => <div key={String(row.id)} className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><b>{String(row.name || row.question || row.person_name || row.title || row.label || row.value || row.date_label)}</b><div className="mt-1 text-xs text-slate-500">{row.published === false ? 'Hidden' : 'Published'} · Order {Number(row.sort_order || 0)}</div></div>
          <div className="flex gap-2">
            <button type="button" className="btn btn-outline px-3 py-2" onClick={() => setEditing(editing?.id === row.id ? null : { ...row })}>{editing?.id === row.id ? 'Close' : 'Edit'}</button>
            <button type="button" onClick={() => void remove(row.id)} className="btn btn-outline px-3 py-2 text-red-700">Delete</button>
          </div>
        </div>
        {editing && editing.id === row.id && (
          <form onSubmit={saveEdit} className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 md:grid-cols-2">
            {contentEditFields[type].map(field => field.name === 'program_id'
              ? <label key={field.name} className="grid gap-1 text-sm font-bold">{field.label}<select className="input" name={field.name} defaultValue={String(editing[field.name] || '')} required><option value="" disabled>Select program</option>{programs.map(program => <option key={program.id} value={program.id}>{program.title}</option>)}</select></label>
              : <label key={field.name} className="grid gap-1 text-sm font-bold">{field.label}{field.multiline
                ? <textarea className="input" name={field.name} defaultValue={String(editing[field.name] || '')} rows={3} />
                : <input className="input" name={field.name} defaultValue={String(editing[field.name] || '')} />}
              </label>)}
            <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" name="published" defaultChecked={editing.published !== false} />Visible on public site</label>
            <label className="grid gap-1 text-sm font-bold">Display order<input className="input" name="sort_order" type="number" min="0" defaultValue={Number(editing.sort_order || 0)} /></label>
            <button className="btn btn-primary md:col-span-2">Save changes</button>
          </form>
        )}
      </div>)}
      {!rows.length && <p className="p-4 text-sm text-slate-500">No content has been added.</p>}</div>
      {type === 'speakers' && <ProgramSpeakerAdmin programs={programs} speakers={rows} />}
    </div>
  );
}

function ProgramSpeakerAdmin({ programs, speakers }: { programs: Program[]; speakers: Array<Record<string, unknown>> }) {
  const [links, setLinks] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState<string>('');
  const refresh = () => api<Array<Record<string, unknown>>>('/api/admin/program-speakers').then(setLinks).catch(err => setError(errorMessage(err)));
  useEffect(() => { void refresh(); }, []);

  const assign = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      await api('/api/admin/program-speakers', {
        method: 'POST',
        body: JSON.stringify({
          program_id: String(form.get('program_id') || ''),
          speaker_id: String(form.get('speaker_id') || ''),
          topic: String(form.get('topic') || '')
        })
      });
      event.currentTarget.reset();
      refresh();
    } catch (err: unknown) { setError(errorMessage(err)); }
  };
  const remove = async (row: Record<string, unknown>) => {
    setError('');
    try {
      await api(`/api/admin/program-speakers/${String(row.program_id)}/${String(row.speaker_id)}`, { method: 'DELETE' });
      refresh();
    } catch (err: unknown) { setError(errorMessage(err)); }
  };

  return (
    <section className="card grid gap-4 p-5">
      <div><h3 className="text-lg font-black">Assign speakers to programs</h3><p className="mt-1 text-sm text-slate-500">Program details show assigned speakers and topics.</p></div>
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <form onSubmit={assign} className="grid gap-3 md:grid-cols-4">
        <select className="input" name="program_id" required defaultValue=""><option value="" disabled>Select program</option>{programs.map(program => <option key={program.id} value={program.id}>{program.title}</option>)}</select>
        <select className="input" name="speaker_id" required defaultValue=""><option value="" disabled>Select speaker</option>{speakers.map(speaker => <option key={String(speaker.id)} value={String(speaker.id)}>{String(speaker.name)}</option>)}</select>
        <input className="input" name="topic" placeholder="Talk / topic (optional)" />
        <button className="btn btn-primary" disabled={!programs.length || !speakers.length}>Assign Speaker</button>
      </form>
      <div className="divide-y">
        {links.map(link => <div key={`${String(link.program_id)}:${String(link.speaker_id)}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div><b>{String(link.speaker_name)}</b><div className="text-sm text-slate-500">{String(link.program_title)}{link.topic ? ` · ${String(link.topic)}` : ''}</div></div>
          <button type="button" className="btn btn-outline px-3 py-2 text-red-700" onClick={() => void remove(link)}>Unassign</button>
        </div>)}
      </div>
    </section>
  );
}

function MetadataAdmin() {
  const [metadata, setMetadata] = useState<Record<string, unknown>>({});
  useEffect(() => { api<Record<string, unknown>>('/api/metadata').then(setMetadata).catch(console.error); }, []);
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await api('/api/admin/metadata',{method:'PUT',body:JSON.stringify({title:String(form.get('title')||''),description:String(form.get('description')||''),og_image:String(form.get('og_image')||''),privacy_policy:String(form.get('privacy_policy')||''),terms:String(form.get('terms')||''),cookie_consent:true})});
  };
  return <form onSubmit={save} className="card mt-5 grid gap-3 p-5"><input className="input" name="title" defaultValue={String(metadata.title||'')} placeholder="SEO title" /><textarea className="input" name="description" defaultValue={String(metadata.description||'')} placeholder="SEO description" rows={3} /><input className="input" name="og_image" defaultValue={String(metadata.og_image||'')} placeholder="Social sharing image URL" /><textarea className="input" name="privacy_policy" defaultValue={String(metadata.privacy_policy||'')} placeholder="Privacy policy" rows={5} /><textarea className="input" name="terms" defaultValue={String(metadata.terms||'')} placeholder="Terms of use" rows={5} /><button className="btn btn-primary">Save SEO &amp; Policies</button></form>;
}

function PasswordAdmin() {
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setDone(false);
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const currentPassword = String(form.get('current_password') || '');
    const newPassword = String(form.get('new_password') || '');
    const confirmPassword = String(form.get('confirm_password') || '');
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match');
      setBusy(false);
      return;
    }
    try {
      await api('/api/admin/password', {
        method: 'PUT',
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword })
      });
      setDone(true);
      event.currentTarget.reset();
      window.setTimeout(() => { window.location.reload(); }, 600);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="card mt-5 grid max-w-xl gap-3 p-5">
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm font-bold text-red-700">{error}</div>}
      {done && <div className="rounded-lg bg-emerald-50 p-3 text-sm font-bold text-emerald-800">Password changed. Please sign in again.</div>}
      <PasswordInput className="input" name="current_password" placeholder="Current password" autoComplete="current-password" required />
      <PasswordInput className="input" name="new_password" placeholder="New password (12+ characters)" autoComplete="new-password" minLength={12} required />
      <PasswordInput className="input" name="confirm_password" placeholder="Confirm new password" autoComplete="new-password" minLength={12} required />
      <button disabled={busy} className="btn btn-primary">{busy ? 'Changing...' : 'Change Admin Password'}</button>
    </form>
  );
}

function SettingsAdmin({ settings, refresh }: { settings: PaymentSettings; refresh: () => void }) {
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

function SmsAdmin({ programs }: { programs: Program[] }) {
  const [programId, setProgramId] = useState<string>('');
  const [message, setMessage] = useState<string>('Hi {name}, remember your Success Africa session. Your ticket is {ticket_code}.');
  const [done, setDone] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [logs, setLogs] = useState<Array<{ id: string; recipient: string; purpose: string; status: string; error: string | null; created_at: string }>>([]);
  const refreshLogs = () => api<{ sms: typeof logs }>('/api/admin/notifications/logs').then(result => setLogs(result.sms)).catch(error => setError(errorMessage(error)));
  useEffect(() => { void refreshLogs(); }, []);
  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDone('');
    setError('');
    try {
      const result = await api<{ recipients: number; sent: number; skipped: number; failed: number }>('/api/admin/sms/broadcast', { method: 'POST', body: JSON.stringify({ program_id: programId, message }) });
      setDone(`${result.sent} sent, ${result.skipped} skipped, ${result.failed} failed (${result.recipients} opted-in recipients).`);
      refreshLogs();
    } catch (error: unknown) {
      setError(errorMessage(error));
    }
  };
  return (
    <div className="mt-5 grid gap-5">
    <form onSubmit={send} className="card max-w-3xl p-5">
      <select className="input" value={programId} onChange={event => setProgramId(event.target.value)} required>
        <option value="">Select target program</option>
        {programs.map(program => <option key={program.id} value={program.id}>{program.title}</option>)}
      </select>
      <div className="my-3 text-xs text-slate-500">Only delegates who opted into event updates receive this message. Available variables: {'{name}'} {'{ticket_code}'}.</div>
      <textarea className="input" rows={5} maxLength={500} value={message} onChange={event => setMessage(event.target.value)} required />
      <button className="btn btn-primary mt-3"><Send size={16}/> Preview &amp; Dispatch SMS</button>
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
