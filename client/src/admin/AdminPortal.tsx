import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { CheckCircle2, LockKeyhole, Search } from 'lucide-react';
import { PasswordInput } from '../components/PasswordInput';
import { api, errorMessage } from '../lib/api';
import type { DashboardStats, FormQuestion, PageSettings, PaymentSettings, Program, Registration } from '../types';
import { AdminAuthLayout, AdminLoadingScreen } from './AdminChrome';
import { adminTabs, type AdminRole, type AdminTab } from './AdminNavigation';
import { AdminWorkspace } from './AdminWorkspace';
import { AdminOverview } from './AdminOverview';
import { AdminInbox } from './AdminInbox';
import { AdminNotifications } from './AdminNotifications';
import { AdminReports } from './AdminReports';
import { SubmissionAnswers } from './SubmissionAnswers';
import { AdminMasterclassApplications } from './AdminMasterclassApplications';
import { SetPasswordForm, PasswordAdmin } from './AdminPassword';
import { FormBuilderAdmin } from './AdminFormBuilder';
import { ProgramAdmin, PageSettingsAdmin } from './AdminProgramManagement';
import { PartnerAdmin, WaitlistAdmin, VolunteerApplicationsAdmin } from './AdminApplications';
import { ReadinessAdmin, RefundAdmin, PromoAdmin } from './AdminOperations';
import { RoleAdmin, AuditAdmin } from './AdminAccess';
import { ContentAdmin } from './AdminContent';
import { EmailAdmin, MetadataAdmin, SettingsAdmin, SmsAdmin } from './AdminConfiguration';
import { AdminCareers } from './AdminCareers';

export function AdminPortal() {
  const setPasswordToken = new URLSearchParams(window.location.search).get('set-password');
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [role, setRole] = useState<AdminRole>('SUPER_ADMIN');
  const [checkingSession, setCheckingSession] = useState<boolean>(true);
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [loginBusy, setLoginBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [settings, setSettings] = useState<PaymentSettings>({});
  const [pageSettings, setPageSettings] = useState<PageSettings>({});
  const [formQuestions, setFormQuestions] = useState<Record<'registration' | 'masterclass' | 'partner' | 'volunteer', FormQuestion[]>>({
    registration: [],
    masterclass: [],
    partner: [],
    volunteer: []
  });
  const [search, setSearch] = useState<string>('');
  const [attendeeProgramFilter, setAttendeeProgramFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  useEffect(() => {
    api<{ authenticated: boolean; role: AdminRole }>('/api/admin/session')
      .then(result => {
        if (result.role === 'USHER') {
          window.location.replace('/usher/');
          return;
        }
        setRole(result.role);
        setAuthenticated(true);
      })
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
    } catch (err: unknown) {
      const message = errorMessage(err);
      if (message === 'Usher accounts must sign in at /usher') {
        window.location.href = '/usher/';
      } else {
        setError(message);
      }
    }
    finally { setLoginBusy(false); }
  };
  const logout = async () => {
    await api('/api/admin/logout', { method: 'POST' }).catch(console.error);
    window.location.href = '/';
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
    const programPath = role === 'SUPER_ADMIN' || role === 'PROGRAM_ADMIN'
      ? '/api/admin/programs'
      : '/api/programs';
    api<Program[]>(programPath).then(setPrograms).catch(console.error);
    api<PaymentSettings>('/api/settings/payment').then(setSettings).catch(console.error);
    api<PageSettings>('/api/settings/pages').then(setPageSettings).catch(console.error);
    Promise.all([
      api<FormQuestion[]>('/api/forms/registration'),
      api<FormQuestion[]>('/api/forms/masterclass'),
      api<FormQuestion[]>('/api/forms/partner'),
      api<FormQuestion[]>('/api/forms/volunteer')
    ])
      .then(([registration, masterclass, partner, volunteer]) => setFormQuestions({ registration, masterclass, partner, volunteer }))
      .catch(console.error);
  }, [authenticated, role]);

  useEffect(() => setPage(1), [search, attendeeProgramFilter]);

  useEffect(() => {
    const navigate = (event: Event) => {
      const target = (event as CustomEvent<AdminTab>).detail;
      if (adminTabs.some(tabItem => tabItem.id === target)) setTab(target);
    };
    window.addEventListener('admin-navigate', navigate);
    return () => window.removeEventListener('admin-navigate', navigate);
  }, []);

  if (setPasswordToken) {
    return <SetPasswordForm token={setPasswordToken} />;
  }

  if (checkingSession) {
    return <AdminLoadingScreen message="Checking administrator access..." />;
  }

  if (!authenticated) {
    return (
      <AdminAuthLayout
        eyebrow="ADMINISTRATOR ACCESS"
        headline="The work behind the movement."
        description="A focused workspace for LEC Group programs, people and operations."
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
  const programOptions = new Map<string, string>();
  programs.forEach(program => programOptions.set(program.id, program.title));
  registrations.forEach(registration => {
    if (registration.title && !programOptions.has(registration.program_id)) {
      programOptions.set(registration.program_id, registration.title);
    }
  });
  const filtered = registrations.filter(registration =>
    (attendeeProgramFilter === 'ALL' || registration.program_id === attendeeProgramFilter)
    && `${registration.full_name} ${registration.phone} ${registration.ticket_code} ${registration.title}`.toLowerCase().includes(search.toLowerCase())
  );
  const masterclassApplications = registrations.filter(registration => registration.program_type === 'MASTERCLASS');
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pagedRegistrations = filtered.slice((page - 1) * pageSize, page * pageSize);
  const activeTab = adminTabs.find(item => item.id === tab) ?? adminTabs[0];
  return (
    <AdminWorkspace
      tab={tab}
      role={role}
      open={sidebarOpen}
      activeTab={activeTab}
      resultCount={tab === 'attendees' ? filtered.length : tab === 'masterclass-applications' ? masterclassApplications.length : undefined}
      onToggle={() => setSidebarOpen(value => !value)}
      onClose={() => setSidebarOpen(false)}
      onChange={setTab}
      onLogout={() => void logout()}
    >
        {tab === 'overview' && <AdminOverview stats={stats} />}
        {tab === 'inbox' && <AdminInbox />}
        {tab === 'attendees' && (
          <div className="mt-5 card overflow-hidden">
            <div className="flex flex-col justify-between gap-3 border-b p-4 md:flex-row">
              <div className="relative max-w-md"><Search className="absolute left-3 top-3 text-slate-400" size={18}/><input className="input pl-10" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, phone or ticket"/></div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <label className="sr-only" htmlFor="attendee-program-filter">Filter by program</label>
                <select id="attendee-program-filter" className="input sm:max-w-64" value={attendeeProgramFilter} onChange={event => setAttendeeProgramFilter(event.target.value)}>
                  <option value="ALL">All programs</option>
                  {Array.from(programOptions, ([id, title]) => <option key={id} value={id}>{title}</option>)}
                </select>
                <a className="btn btn-outline" href={attendeeProgramFilter === 'ALL' ? '/api/admin/registrations/export' : `/api/admin/registrations/export?program_id=${encodeURIComponent(attendeeProgramFilter)}`} target="_blank" rel="noopener noreferrer">Export CSV</a>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-4">Delegate</th><th>Program</th><th>Tier / MoMo reference</th><th>Ticket</th><th>Payment</th><th>Check-in</th><th /></tr></thead>
                <tbody>{pagedRegistrations.map(registration => (
                  <tr key={registration.id} className="border-t">
                    <td className="p-4">
                      <b>{registration.full_name}</b>
                      <div className="text-xs text-slate-500">{registration.phone}</div>
                      <SubmissionAnswers value={registration.custom_answers} questions={formQuestions.registration} />
                    </td>
                    <td>{registration.title}</td>
                    <td className="py-3">
                      <div>{registration.tier_name || '—'}</div>
                      {registration.momo_reference_id && <div className="mt-1 text-xs text-slate-500">MoMo: {registration.momo_reference_id}</div>}
                    </td>
                    <td className="font-mono font-bold">{registration.ticket_code}</td>
                    <td><span className={`badge ${['FREE','PAID'].includes(registration.payment_status) ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{registration.payment_status}</span></td>
                    <td>{registration.checked_in ? <CheckCircle2 className="text-emerald-600" size={18}/> : 'Not checked'}</td>
                    <td className="pr-4">{registration.payment_status === 'PENDING_VERIFY' && <button onClick={() => approve(registration.id)} className="btn btn-gold py-2">Approve</button>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            {pageCount > 1 && (
              <div className="flex items-center justify-between gap-3 border-t p-4 text-sm">
                <button type="button" className="btn btn-outline py-2" disabled={page === 1} onClick={() => setPage(value => Math.max(1, value - 1))}>Previous</button>
                <span>Page {page} of {pageCount}</span>
                <button type="button" className="btn btn-outline py-2" disabled={page === pageCount} onClick={() => setPage(value => Math.min(pageCount, value + 1))}>Next</button>
              </div>
            )}
          </div>
        )}
        {tab === 'waitlist' && <WaitlistAdmin />}
        {tab === 'masterclass-applications' && <AdminMasterclassApplications rows={masterclassApplications} programs={programs} formQuestions={formQuestions.masterclass} onApprove={approve} />}
        {tab === 'volunteers' && <VolunteerApplicationsAdmin formQuestions={formQuestions.volunteer} />}
        {tab === 'readiness' && <ReadinessAdmin />}
        {tab === 'programs' && <ProgramAdmin programs={programs} refresh={() => api<Program[]>('/api/admin/programs').then(setPrograms)} />}
        {tab === 'careers' && <AdminCareers />}
        {tab === 'pages' && <PageSettingsAdmin settings={pageSettings} refresh={() => api<PageSettings>('/api/settings/pages').then(setPageSettings)} />}
        {tab === 'content' && <ContentAdmin programs={programs} />}
        {tab === 'partners' && <PartnerAdmin formQuestions={formQuestions.partner} />}
        {tab === 'forms' && <FormBuilderAdmin />}
        {tab === 'refunds' && <RefundAdmin />}
        {tab === 'promo' && <PromoAdmin />}
        {tab === 'roles' && <RoleAdmin />}
        {tab === 'audit' && <AuditAdmin />}
        {tab === 'metadata' && <MetadataAdmin />}
        {tab === 'settings' && <SettingsAdmin settings={settings} refresh={() => api<PaymentSettings>('/api/settings/payment').then(setSettings)} />}
        {tab === 'password' && <PasswordAdmin />}
        {tab === 'sms' && <SmsAdmin programs={programs} />}
        {tab === 'email-broadcast' && <EmailAdmin programs={programs} />}
        {tab === 'notifications' && <AdminNotifications />}
        {tab === 'reports' && <AdminReports />}
    </AdminWorkspace>
  );
}
