import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  CheckCircle2, LockKeyhole, Search, Send, X
} from 'lucide-react';
import { ImagePicker } from '../components/ImagePicker';
import { PasswordInput } from '../components/PasswordInput';
import { api, errorMessage } from '../lib/api';
import type { DashboardStats, FormQuestion, FormQuestionType, PageSettings, PaymentSettings, Program, Registration, VolunteerApplication, WaitingListEntry } from '../types';
import { AdminAuthLayout, AdminLoadingScreen } from './AdminChrome';
import { adminTabs, type AdminRole, type AdminTab } from './AdminNavigation';
import { AdminWorkspace } from './AdminWorkspace';
import { AdminOverview } from './AdminOverview';
import { AdminInbox } from './AdminInbox';
import { AdminNotifications } from './AdminNotifications';
import { AdminReports } from './AdminReports';
import { SubmissionAnswers } from './SubmissionAnswers';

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
  const [formQuestions, setFormQuestions] = useState<Record<'registration' | 'partner' | 'volunteer', FormQuestion[]>>({
    registration: [],
    partner: [],
    volunteer: []
  });
  const [search, setSearch] = useState<string>('');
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
      api<FormQuestion[]>('/api/forms/partner'),
      api<FormQuestion[]>('/api/forms/volunteer')
    ])
      .then(([registration, partner, volunteer]) => setFormQuestions({ registration, partner, volunteer }))
      .catch(console.error);
  }, [authenticated, role]);

  useEffect(() => setPage(1), [search]);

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
  const filtered = registrations.filter(registration => `${registration.full_name} ${registration.phone} ${registration.ticket_code} ${registration.title}`.toLowerCase().includes(search.toLowerCase()));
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
      resultCount={tab === 'attendees' ? filtered.length : undefined}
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
              <a className="btn btn-outline" href="/api/admin/registrations/export" target="_blank">Export CSV</a>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-4">Delegate</th><th>Program</th><th>Ticket</th><th>Payment</th><th>Check-in</th><th /></tr></thead>
                <tbody>{pagedRegistrations.map(registration => (
                  <tr key={registration.id} className="border-t">
                    <td className="p-4">
                      <b>{registration.full_name}</b>
                      <div className="text-xs text-slate-500">{registration.phone}</div>
                      <SubmissionAnswers value={registration.custom_answers} questions={formQuestions.registration} />
                    </td>
                    <td>{registration.title}</td><td className="font-mono font-bold">{registration.ticket_code}</td>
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
        {tab === 'volunteers' && <VolunteerApplicationsAdmin formQuestions={formQuestions.volunteer} />}
        {tab === 'readiness' && <ReadinessAdmin />}
        {tab === 'programs' && <ProgramAdmin programs={programs} refresh={() => api<Program[]>('/api/admin/programs').then(setPrograms)} />}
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
        {tab === 'notifications' && <AdminNotifications />}
        {tab === 'reports' && <AdminReports />}
    </AdminWorkspace>
  );
}

function SetPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await api('/api/admin/set-password', {
        method: 'POST',
        body: JSON.stringify({ token, password })
      });
      setDone(true);
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminAuthLayout
      eyebrow="TEAM ACCOUNT"
      headline="Set your secure password."
      description="Use the invitation link from your email to create your own password."
      formTitle="Create your password"
      formDescription="Choose a password with at least 8 characters."
      icon={LockKeyhole}
    >
      {done ? (
        <div className="admin-form-success" role="status">
          <b>Password created.</b>
          <p>You can now sign in with your email and new password.</p>
          <a className="btn btn-primary mt-4 w-full" href="/admin/">Go to LEC Group team login</a>
        </div>
      ) : (
        <form onSubmit={submit} className="admin-auth-form">
          {error && <div className="admin-form-error" role="alert">{error}</div>}
          <label><span>New password</span><PasswordInput className="input" value={password} onChange={event => setPassword(event.target.value)} autoComplete="new-password" minLength={8} required /></label>
          <label><span>Confirm password</span><PasswordInput className="input" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={8} required /></label>
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Creating password...' : 'Create password'}</button>
        </form>
      )}
    </AdminAuthLayout>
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

const choiceQuestionTypes: FormQuestionType[] = ['single_choice', 'multiple_choice', 'dropdown'];
type AdminFormKey = 'registration' | 'partner' | 'volunteer';

function FormBuilderAdmin() {
  const [formKey, setFormKey] = useState<AdminFormKey>('registration');
  const [targetMode, setTargetMode] = useState<'one' | 'multiple'>('one');
  const [selectedFormKeys, setSelectedFormKeys] = useState<AdminFormKey[]>(['registration']);
  const [fields, setFields] = useState<FormQuestion[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [notice, setNotice] = useState<string>('');
  const [draggedFieldId, setDraggedFieldId] = useState<string | null>(null);
  const [dragOverFieldId, setDragOverFieldId] = useState<string | null>(null);

  const load = async (key: AdminFormKey) => {
    setLoading(true);
    setError('');
    setNotice('');
    try { setFields(await api<FormQuestion[]>(`/api/forms/${key}`)); }
    catch (err: unknown) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    void load(targetMode === 'one' ? formKey : selectedFormKeys[0]);
  }, [formKey, targetMode]);

  const updateField = (id: string, patch: Partial<FormQuestion>) => {
    setFields(current => current.map(field => field.id === id ? { ...field, ...patch } : field));
  };
  const reorderField = (sourceId: string, targetId: string) => {
    setFields(current => {
      const sourceIndex = current.findIndex(field => field.id === sourceId);
      const targetIndex = current.findIndex(field => field.id === targetId);
      if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return current;
      const next = [...current];
      const [moved] = next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };
  const moveField = (id: string, offset: -1 | 1) => {
    setFields(current => {
      const index = current.findIndex(field => field.id === id);
      const targetIndex = index + offset;
      if (index < 0 || targetIndex < 0 || targetIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
      return next;
    });
  };
  const optionIsDuplicate = (options: string[], optionIndex: number) => {
    const option = options[optionIndex]?.trim().toLowerCase();
    return Boolean(option) && options.some((value, index) =>
      index !== optionIndex && value.trim().toLowerCase() === option
    );
  };
  const save = async () => {
    const normalizedFields = fields.map(field => ({
      ...field,
      options: choiceQuestionTypes.includes(field.type)
        ? field.options.map(option => option.trim()).filter(Boolean)
        : []
    }));
    const questionWithoutOptions = normalizedFields.find(field =>
      choiceQuestionTypes.includes(field.type) && field.options.length === 0
    );
    if (questionWithoutOptions) {
      setError(`Add at least one answer option for "${questionWithoutOptions.label}".`);
      setNotice('');
      return;
    }
    const questionWithDuplicateOptions = normalizedFields.find(field =>
      choiceQuestionTypes.includes(field.type) && field.options.some((_, index) => optionIsDuplicate(field.options, index))
    );
    if (questionWithDuplicateOptions) {
      setError(`Remove duplicate answer options from "${questionWithDuplicateOptions.label}".`);
      setNotice('');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const formKeys = targetMode === 'one' ? [formKey] : selectedFormKeys;
      const saved = await api<Record<string, FormQuestion[]>>('/api/admin/forms', {
        method: 'PUT',
        body: JSON.stringify({ form_keys: formKeys, fields: normalizedFields })
      });
      setFields(saved[formKeys[0]]);
      const names: Record<AdminFormKey, string> = {
        registration: 'Program registration',
        partner: 'Partner / sponsorship inquiry',
        volunteer: 'Volunteer application'
      };
      setNotice(`Form questions saved for ${formKeys.map(key => names[key]).join(' and ')}.`);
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

  const toggleTarget = (key: AdminFormKey) => {
    setSelectedFormKeys(current => current.includes(key)
      ? current.filter(item => item !== key)
      : [...current, key]);
  };

  return (
    <section className="mt-5 grid gap-4">
      <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-black">Form Builder</h2>
          <p className="mt-1 text-sm text-slate-500">Choose what to ask and which answer format to use.</p>
          {formKey === 'volunteer' && <p className="mt-2 text-xs text-slate-500">Volunteer contact and application fields stay in place; these questions are added to the volunteer form.</p>}
        </div>
        <div className="grid gap-3 sm:min-w-72">
          <label className="grid gap-1 text-sm font-bold">Apply to
            <select className="input" value={targetMode} onChange={event => {
              const mode = event.target.value as 'one' | 'multiple';
              setTargetMode(mode);
              if (mode === 'multiple') setSelectedFormKeys([formKey]);
            }}>
              <option value="one">One form</option>
              <option value="multiple">Multiple forms</option>
            </select>
          </label>
          {targetMode === 'one' ? (
            <label className="grid gap-1 text-sm font-bold">Form
              <select className="input" value={formKey} onChange={event => setFormKey(event.target.value as AdminFormKey)}>
                <option value="registration">Program registration</option>
                <option value="partner">Partner / sponsorship inquiry</option>
                <option value="volunteer">Volunteer application</option>
              </select>
            </label>
          ) : (
            <div className="grid gap-2 rounded-xl border border-slate-200 p-3">
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={selectedFormKeys.includes('registration')} onChange={() => toggleTarget('registration')} />
                Program registration
              </label>
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={selectedFormKeys.includes('partner')} onChange={() => toggleTarget('partner')} />
                Partner / sponsorship inquiry
              </label>
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={selectedFormKeys.includes('volunteer')} onChange={() => toggleTarget('volunteer')} />
                Volunteer application
              </label>
            </div>
          )}
        </div>
      </div>
      {targetMode === 'multiple' && (
        <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
          Saving will replace the questions in every selected form with the fields shown below.
        </div>
      )}
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm font-bold text-red-700">{error}</div>}
      {notice && <div className="rounded-lg bg-emerald-50 p-3 text-sm font-bold text-emerald-800">{notice}</div>}
      {loading ? <div className="card p-6 text-slate-500">Loading form questions...</div> : (
        <>
          {fields.map((field, index) => (
            <article
              key={field.id}
              className={`card admin-question-card grid gap-4 p-5 ${dragOverFieldId === field.id ? 'drag-target' : ''}`}
              onDragOver={event => {
                if (!draggedFieldId) return;
                event.preventDefault();
                setDragOverFieldId(field.id);
              }}
              onDrop={event => {
                event.preventDefault();
                const sourceId = event.dataTransfer.getData('text/plain') || draggedFieldId;
                if (sourceId) reorderField(sourceId, field.id);
                setDraggedFieldId(null);
                setDragOverFieldId(null);
              }}
            >
              <div className="admin-question-topline flex items-start gap-3">
                <button
                  type="button"
                  className="admin-question-drag"
                  draggable
                  aria-label={`Drag to reorder question ${index + 1}`}
                  title="Drag to reorder"
                  onDragStart={event => {
                    setDraggedFieldId(field.id);
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/plain', field.id);
                  }}
                  onDragEnd={() => {
                    setDraggedFieldId(null);
                    setDragOverFieldId(null);
                  }}
                >
                  <span aria-hidden="true">⋮⋮</span>
                </button>
                <span className="mt-3 text-sm font-bold text-slate-400">{index + 1}.</span>
                <div className="admin-question-fields grid min-w-0 flex-1 gap-3 md:grid-cols-2">
                  <input className="input" value={field.label} maxLength={160} aria-label="Question label" onChange={event => updateField(field.id, { label: event.target.value })} />
                  <select className="input" value={field.type} aria-label="Answer type" onChange={event => {
                    const type = event.target.value as FormQuestionType;
                    setFields(current => current.map(item => {
                      if (item.id !== field.id) return item;
                      const options = choiceQuestionTypes.includes(type)
                        ? (choiceQuestionTypes.includes(item.type) && item.options.length ? item.options : ['', ''])
                        : [];
                      return { ...item, type, options };
                    }));
                  }}>
                    {questionTypes.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}
                  </select>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button type="button" className="admin-question-move" disabled={index === 0} onClick={() => moveField(field.id, -1)} aria-label={`Move question ${index + 1} up`}>Move up</button>
                  <button type="button" className="admin-question-move" disabled={index === fields.length - 1} onClick={() => moveField(field.id, 1)} aria-label={`Move question ${index + 1} down`}>Move down</button>
                  <button type="button" className="btn btn-outline py-2 text-red-700" aria-label={`Remove question ${index + 1}`} onClick={() => setFields(current => current.filter(item => item.id !== field.id))}><X size={16}/></button>
                </div>
              </div>
              {choiceQuestionTypes.includes(field.type) && (
                <div className="grid gap-2 pl-7">
                  <p className="text-sm font-bold">Answer options</p>
                  {field.options.map((option, optionIndex) => {
                    const duplicate = optionIsDuplicate(field.options, optionIndex);
                    const duplicateMessageId = `${field.id}-option-${optionIndex}-duplicate`;
                    return (
                    <div key={`${field.id}-option-${optionIndex}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                      <label className="sr-only" htmlFor={`${field.id}-option-${optionIndex}`}>Option {optionIndex + 1}</label>
                      <input
                        id={`${field.id}-option-${optionIndex}`}
                        className="input"
                        value={option}
                        maxLength={120}
                        placeholder={`Option ${optionIndex + 1}`}
                        aria-invalid={duplicate || undefined}
                        aria-describedby={duplicate ? duplicateMessageId : undefined}
                        onChange={event => {
                          const value = event.target.value;
                          setFields(current => current.map(item => item.id === field.id
                            ? { ...item, options: item.options.map((optionValue, index) => index === optionIndex ? value : optionValue) }
                            : item));
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-outline shrink-0 px-3 py-2 text-red-700"
                        aria-label={`Remove option ${optionIndex + 1}`}
                        onClick={() => setFields(current => current.map(item => item.id === field.id
                          ? { ...item, options: item.options.filter((_, index) => index !== optionIndex) }
                          : item))}
                      >
                        <X size={16} />
                      </button>
                      {duplicate && <span id={duplicateMessageId} className="admin-option-error col-span-2" role="status">Duplicate answer option.</span>}
                    </div>
                    );
                  })}
                  <button
                    type="button"
                    className="btn btn-outline justify-self-start py-2"
                    onClick={() => setFields(current => current.map(item => item.id === field.id
                      ? { ...item, options: [...item.options, ''] }
                      : item))}
                  >
                    Add option
                  </button>
                </div>
              )}
              <label className="flex items-center gap-2 pl-7 text-sm font-bold"><input type="checkbox" checked={field.required} onChange={event => updateField(field.id, { required: event.target.checked })} />Required</label>
            </article>
          ))}
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-outline" onClick={addField}>Add question</button>
            <button type="button" className="btn btn-primary" disabled={saving || (targetMode === 'multiple' && selectedFormKeys.length === 0)} onClick={() => void save()}>
              {saving ? 'Saving...' : targetMode === 'multiple' ? `Save to ${selectedFormKeys.length} form${selectedFormKeys.length === 1 ? '' : 's'}` : 'Save form questions'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function ProgramAdmin({ programs, refresh }: { programs: Program[]; refresh: () => void }) {
  const [open, setOpen] = useState<boolean>(false);
  const [editing, setEditing] = useState<Program | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');

  const programData = (form: FormData) => ({
    title: String(form.get('title') ?? ''),
    type: form.get('type') === 'MASTERCLASS' ? 'MASTERCLASS' : 'SUMMIT',
    category: String(form.get('category') ?? ''),
    venue: String(form.get('venue') ?? ''),
    city: String(form.get('city') ?? ''),
    date_display: String(form.get('date_display') ?? ''),
    start_date: form.get('start_date') ? new Date(String(form.get('start_date'))).toISOString() : null,
    end_date: form.get('end_date') ? new Date(String(form.get('end_date'))).toISOString() : null,
    capacity: Number(form.get('capacity')),
    price_ghs: Number(form.get('price_ghs') || 0),
    volunteer_fee_enabled: form.has('volunteer_fee_enabled'),
    volunteer_fee_ghs: Number(form.get('volunteer_fee_ghs') || 0),
    status: form.get('status') === 'DRAFT' || form.get('status') === 'CLOSED' ? form.get('status') : 'OPEN',
    is_paid: form.get('is_paid') === 'on',
    description: String(form.get('description') ?? ''),
    banner_url: String(form.get('banner_url') ?? ''),
    highlights: String(form.get('highlights') ?? '').split('\n').filter(Boolean)
  });

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api<Program>(editing ? `/api/admin/programs/${editing.id}` : '/api/admin/programs', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify(programData(form))
      });
      setOpen(false);
      setEditing(null);
      refresh();
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (program: Program) => {
    if (!window.confirm(`Delete "${program.title}"? Registrations and related program data will also be removed.`)) return;
    setError('');
    try {
      await api(`/api/admin/programs/${program.id}`, { method: 'DELETE' });
      refresh();
    } catch (deleteError: unknown) {
      setError(errorMessage(deleteError));
    }
  };
  const duplicate = async (program: Program) => {
    setError('');
    try {
      await api(`/api/admin/programs/${program.id}/duplicate`, { method: 'POST' });
      refresh();
    } catch (duplicateError: unknown) {
      setError(errorMessage(duplicateError));
    }
  };
  const visiblePrograms = programs.filter(program =>
    `${program.title} ${program.venue || ''} ${program.city || ''}`.toLowerCase().includes(search.toLowerCase())
  );
  return (
    <div className="mt-5">
      <button onClick={() => { setEditing(null); setOpen(!open); setError(''); }} className="btn btn-primary">{open && !editing ? 'Close Form' : 'Publish New Program'}</button>
      <input className="input mt-4" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search programs" />
      {error && <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}
      {open && (
        <form key={editing?.id || 'new-program'} onSubmit={submit} className="card mt-4 grid gap-3 p-5 md:grid-cols-2">
          <input className="input" name="title" defaultValue={editing?.title} placeholder="Program title" required />
          <select className="input" name="type" defaultValue={editing?.type}><option>SUMMIT</option><option>MASTERCLASS</option></select>
          <input className="input" name="category" defaultValue={editing?.category || ''} placeholder="Category" />
          <input className="input" name="venue" defaultValue={editing?.venue || ''} placeholder="Venue" /><input className="input" name="city" defaultValue={editing?.city || ''} placeholder="City" />
          <input className="input" name="date_display" defaultValue={editing?.date_display || ''} placeholder="Date display (e.g. 12 August 2027)" /><input className="input" name="capacity" type="number" defaultValue={editing?.capacity} placeholder="Capacity" required />
          <label className="grid gap-1 text-sm font-bold">Start date &amp; time<input className="input" name="start_date" type="datetime-local" defaultValue={editing?.start_date?.slice(0,16)} /></label>
          <label className="grid gap-1 text-sm font-bold">End date &amp; time<input className="input" name="end_date" type="datetime-local" defaultValue={editing?.end_date?.slice(0,16)} /></label>
          <input className="input" name="price_ghs" type="number" step=".01" defaultValue={editing?.price_ghs} placeholder="Price GHS" />
          <div className="md:col-span-2"><ImagePicker name="banner_url" label="Program banner" defaultValue={editing?.banner_url || ''} required /></div>
          <select className="input" name="status" defaultValue={editing?.status}><option>OPEN</option><option>CLOSED</option><option>DRAFT</option></select>
          <label className="flex items-center gap-2 p-2"><input type="checkbox" name="is_paid" defaultChecked={editing?.is_paid}/> Paid program</label>
          <label className="flex items-center gap-2 p-2 md:col-span-2"><input type="checkbox" name="volunteer_fee_enabled" defaultChecked={editing?.volunteer_fee_enabled === true}/> Require non-refundable volunteer application fee</label>
          <label className="grid gap-1 text-sm font-bold md:col-span-2">Volunteer application fee (GHS)<input className="input" name="volunteer_fee_ghs" type="number" min="0" step=".01" defaultValue={editing?.volunteer_fee_ghs ?? 0} /><span className="font-normal text-slate-500">The fee applies to each volunteer application for this program. Set an amount above zero when enabling it.</span></label>
          <textarea className="input md:col-span-2" name="description" defaultValue={editing?.description || ''} placeholder="Description" />
          <textarea className="input md:col-span-2" name="highlights" defaultValue={(editing as Program & { highlights?: string[] })?.highlights?.join('\n') || ''} placeholder="Highlights, one per line" />
          <button className="btn btn-primary md:col-span-2" disabled={busy}>{busy ? 'Saving...' : editing ? 'Save Changes' : 'Publish Program'}</button>
        </form>
      )}
      <div className="mt-5 grid gap-3">{visiblePrograms.map(program => <div key={program.id} className="card flex flex-wrap items-center justify-between gap-3 p-4"><div><b>{program.title}</b><div className="text-sm text-slate-500">{program.venue} • {program.capacity} seats • {program.status}</div><div className="text-sm text-slate-500">Volunteer fee: {program.volunteer_fee_enabled ? `GHS ${Number(program.volunteer_fee_ghs || 0).toFixed(2)}` : 'None'}</div></div><div className="flex items-center gap-2"><span className="badge bg-emerald-100 text-emerald-700">{program.type}</span><button className="btn btn-outline py-2" onClick={() => void duplicate(program)}>Duplicate</button><button className="btn btn-outline py-2" onClick={() => { setEditing(program); setOpen(true); setError(''); }}>Edit</button><button className="btn btn-outline py-2 text-red-700" onClick={() => void remove(program)}>Delete</button></div></div>)}</div>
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
      registration_email_heading: String(form.get('registration_email_heading') ?? '').trim(),
      registration_email_preheader: String(form.get('registration_email_preheader') ?? '').trim(),
      registration_email_body: String(form.get('registration_email_body') ?? '').trim(),
      registration_sms_template: String(form.get('registration_sms_template') ?? '').trim(),
      waitlist_email_subject: String(form.get('waitlist_email_subject') ?? '').trim(),
      waitlist_email_heading: String(form.get('waitlist_email_heading') ?? '').trim(),
      waitlist_email_preheader: String(form.get('waitlist_email_preheader') ?? '').trim(),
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
          <label className="grid gap-1 text-sm font-bold">Registration email heading
            <input className="input" name="registration_email_heading" defaultValue={settings.registration_email_heading} maxLength={200} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Registration email preview text
            <input className="input" name="registration_email_preheader" defaultValue={settings.registration_email_preheader} maxLength={500} />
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
          <label className="grid gap-1 text-sm font-bold">Waitlist email heading
            <input className="input" name="waitlist_email_heading" defaultValue={settings.waitlist_email_heading} maxLength={200} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Waitlist email preview text
            <input className="input" name="waitlist_email_preheader" defaultValue={settings.waitlist_email_preheader} maxLength={500} />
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

function PartnerAdmin({ formQuestions }: { formQuestions: FormQuestion[] }) {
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

function VolunteerApplicationsAdmin({ formQuestions }: { formQuestions: FormQuestion[] }) {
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
      <form onSubmit={async event => {
        event.preventDefault();
        const target = event.currentTarget;
        const form = new FormData(target);
        await api('/api/admin/promo-codes', {
          method: 'POST',
          body: JSON.stringify({
            code: String(form.get('code') || ''),
            discount_percent: Number(form.get('discount_percent') || 0),
            discount_amount: Number(form.get('discount_amount') || 0),
            valid_until: String(form.get('valid_until') || '') || null,
            active: true
          })
        });
        target.reset();
        refresh();
      }} className="card grid gap-3 p-5 md:grid-cols-2">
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
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const refresh = () => api<Array<Record<string, unknown>>>('/api/admin/roles').then(setRows).catch(console.error);
  useEffect(() => { void refresh(); }, []);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    setError('');
    setNotice('');
    try {
      const result = await api<{ role: string; email_status?: string }>('/api/admin/roles', {
        method: 'POST',
        body: JSON.stringify({ email: String(form.get('email') || ''), role: String(form.get('role') || 'USHER') })
      });
      target.reset();
      refresh();
      setNotice(result.role !== 'SUPER_ADMIN'
        ? result.email_status === 'SENT'
          ? 'Password setup invitation sent by email.'
          : 'Role added, but the invitation email could not be sent.'
        : 'Admin role added.');
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    }
  };
  return (
    <div className="mt-5 grid gap-5">
      <p className="text-sm text-slate-600">Super administrators use the shared password. Program administrators, ushers, and finance users receive an email invitation to create their own password.</p>
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}
      {notice && <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{notice}</div>}
      <form onSubmit={submit} className="card grid gap-3 p-5 md:grid-cols-[1fr_240px_auto]"><input className="input" name="email" type="email" placeholder="Admin email" required /><select className="input" name="role"><option>SUPER_ADMIN</option><option>PROGRAM_ADMIN</option><option>USHER</option><option>FINANCE</option></select><button className="btn btn-primary">Add Role</button></form>
      <div className="card">{rows.map(row => <div key={String(row.id)} className="flex items-center justify-between border-b p-4 last:border-0"><span>{String(row.email)}</span><span className="badge bg-emerald-100 text-emerald-800">{String(row.role)}</span></div>)}</div>
    </div>
  );
}

function AuditAdmin() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = async () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ limit: '100' });
    if (action) params.set('action', action);
    if (entityType) params.set('entity_type', entityType);
    if (from) params.set('from', new Date(from).toISOString());
    if (to) params.set('to', new Date(to).toISOString());
    try { setRows(await api<Array<Record<string, unknown>>>(`/api/admin/audit?${params}`)); }
    catch (loadError: unknown) { setError(errorMessage(loadError)); }
    finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); }, []);
  return (
    <section className="mt-5 grid gap-4">
      <div className="card grid gap-3 p-4 md:grid-cols-4">
        <input className="input" value={action} onChange={event => setAction(event.target.value)} placeholder="Action contains..." />
        <input className="input" value={entityType} onChange={event => setEntityType(event.target.value)} placeholder="Entity type" />
        <input className="input" type="date" value={from} onChange={event => setFrom(event.target.value)} />
        <input className="input" type="date" value={to} onChange={event => setTo(event.target.value)} />
        <button type="button" className="btn btn-primary md:col-span-4" onClick={() => void refresh()}>{loading ? 'Loading...' : 'Apply filters'}</button>
      </div>
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}
      <div className="card">{rows.map(row => <div key={String(row.id)} className="border-b p-4 last:border-0"><b>{String(row.action)}</b><div className="text-sm text-slate-500">{String(row.entity_type || '')} • {String(row.actor || 'System')} • {String(row.created_at)}</div>{row.details !== null && row.details !== undefined && <pre className="mt-2 overflow-x-auto text-xs text-slate-500">{JSON.stringify(row.details, null, 2)}</pre>}</div>)}</div>
      {!loading && !rows.length && <p className="text-sm text-slate-500">No audit activity matches these filters.</p>}
    </section>
  );
}

type AdminContentType = 'speakers'|'testimonials'|'itinerary_items'|'impact_stats'|'media_items'|'program_agenda'|'faqs'|'sponsors';
const contentEditFields: Record<AdminContentType, Array<{ name: string; label: string; multiline?: boolean }>> = {
  speakers: [{ name: 'name', label: 'Name' }, { name: 'role', label: 'Role' }, { name: 'organization', label: 'Organization' }, { name: 'photo_url', label: 'Photo' }, { name: 'bio', label: 'Biography', multiline: true }],
  testimonials: [{ name: 'person_name', label: 'Person name' }, { name: 'person_role', label: 'Role' }, { name: 'photo_url', label: 'Photo' }, { name: 'quote', label: 'Quote', multiline: true }],
  itinerary_items: [{ name: 'date_label', label: 'Date / location' }, { name: 'time_label', label: 'Time' }, { name: 'title', label: 'Title' }, { name: 'venue', label: 'Venue' }],
  impact_stats: [{ name: 'value', label: 'Value' }, { name: 'label', label: 'Label' }],
  media_items: [{ name: 'title', label: 'Title' }, { name: 'image_url', label: 'Image' }, { name: 'category', label: 'Category' }, { name: 'caption', label: 'Caption', multiline: true }],
  program_agenda: [{ name: 'program_id', label: 'Program' }, { name: 'time_label', label: 'Time' }, { name: 'title', label: 'Title' }, { name: 'speaker_name', label: 'Speaker' }, { name: 'description', label: 'Description', multiline: true }],
  faqs: [{ name: 'question', label: 'Question', multiline: true }, { name: 'answer', label: 'Answer', multiline: true }],
  sponsors: [{ name: 'name', label: 'Sponsor name' }, { name: 'logo_url', label: 'Logo' }, { name: 'website_url', label: 'Website URL' }, { name: 'tier', label: 'Sponsor tier' }]
};
const imageFieldNames = new Set(['photo_url','image_url','logo_url','banner_url','og_image']);

function ContentAdmin({ programs }: { programs: Program[] }) {
  const [type, setType] = useState<AdminContentType>('speakers');
  const [formVersion, setFormVersion] = useState(0);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string>('');
  const refresh = () => api<Array<Record<string, unknown>>>(`/api/admin/content/${type}`).then(setRows).catch(console.error);
  useEffect(() => {
    setEditing(null);
    setError('');
    void refresh();
  }, [type]);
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
      setFormVersion(current => current + 1);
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
      <form key={`${type}-${formVersion}`} onSubmit={submit} className="card grid gap-3 p-5 md:grid-cols-2">
        {type==='speakers' && <><input className="input" name="name" placeholder="Speaker name" required /><input className="input" name="role" placeholder="Role" /><input className="input" name="organization" placeholder="Organization" /><div className="md:col-span-2"><ImagePicker name="photo_url" label="Speaker photo" /></div><textarea className="input md:col-span-2" name="bio" placeholder="Biography" /></>}
        {type==='testimonials' && <><input className="input" name="person_name" placeholder="Person name" required /><input className="input" name="person_role" placeholder="Role" /><div className="md:col-span-2"><ImagePicker name="photo_url" label="Testimonial photo" /></div><textarea className="input md:col-span-2" name="quote" placeholder="Testimonial quote" required /></>}
        {type==='itinerary_items' && <><input className="input" name="date_label" placeholder="Date / location" required /><input className="input" name="time_label" placeholder="Time" /><input className="input" name="title" placeholder="Event title" required /><input className="input" name="venue" placeholder="Venue" /></>}
        {type==='impact_stats' && <><input className="input" name="value" placeholder="Value, e.g. 88%" required /><input className="input" name="label" placeholder="Label" required /></>}
        {type==='media_items' && <><input className="input" name="title" placeholder="Image title" /><div className="md:col-span-2"><ImagePicker name="image_url" label="Gallery image" required /></div><input className="input" name="category" placeholder="Category" /><textarea className="input md:col-span-2" name="caption" placeholder="Caption" /></>}
        {type==='program_agenda' && <><select className="input" name="program_id" required defaultValue=""><option value="" disabled>Select a program</option>{programs.map(program => <option key={program.id} value={program.id}>{program.title}</option>)}</select><input className="input" name="time_label" placeholder="Time" /><input className="input" name="title" placeholder="Agenda item" required /><input className="input" name="speaker_name" placeholder="Speaker" /><textarea className="input md:col-span-2" name="description" placeholder="Agenda description" /></>}
        {type==='faqs' && <><input className="input md:col-span-2" name="question" placeholder="Question" required /><textarea className="input md:col-span-2" name="answer" placeholder="Answer" rows={3} required /></>}
        {type==='sponsors' && <><input className="input" name="name" placeholder="Sponsor name" required /><div className="md:col-span-2"><ImagePicker name="logo_url" label="Sponsor logo" required /></div><input className="input" name="website_url" placeholder="Website URL (optional)" /><input className="input" name="tier" placeholder="Sponsor tier (optional)" /></>}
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
              : imageFieldNames.has(field.name)
              ? <div key={field.name} className="grid gap-1 text-sm font-bold">{field.label}<ImagePicker name={field.name} label={field.label} defaultValue={String(editing[field.name] || '')} required={['image_url','logo_url'].includes(field.name)} /></div>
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
    const target = event.currentTarget;
    const form = new FormData(target);
    try {
      await api('/api/admin/program-speakers', {
        method: 'POST',
        body: JSON.stringify({
          program_id: String(form.get('program_id') || ''),
          speaker_id: String(form.get('speaker_id') || ''),
          topic: String(form.get('topic') || '')
        })
      });
      target.reset();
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
  return <form onSubmit={save} className="card mt-5 grid gap-3 p-5"><input className="input" name="title" defaultValue={String(metadata.title||'')} placeholder="SEO title" /><textarea className="input" name="description" defaultValue={String(metadata.description||'')} placeholder="SEO description" rows={3} /><ImagePicker name="og_image" label="Social sharing image" defaultValue={String(metadata.og_image||'')} /><textarea className="input" name="privacy_policy" defaultValue={String(metadata.privacy_policy||'')} placeholder="Privacy policy" rows={5} /><textarea className="input" name="terms" defaultValue={String(metadata.terms||'')} placeholder="Terms of use" rows={5} /><button className="btn btn-primary">Save SEO &amp; Policies</button></form>;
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
    const target = event.currentTarget;
    const form = new FormData(target);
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
      target.reset();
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
      <PasswordInput className="input" name="new_password" placeholder="New password (8+ characters)" autoComplete="new-password" minLength={8} required />
      <PasswordInput className="input" name="confirm_password" placeholder="Confirm new password" autoComplete="new-password" minLength={8} required />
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
      <div className="my-3 text-xs text-slate-500">All registered delegates receive this message. Available variables: {'{name}'} {'{ticket_code}'}. </div>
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
