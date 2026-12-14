import { useState } from 'react';
import type { FormEvent } from 'react';
import { LockKeyhole } from 'lucide-react';
import { PasswordInput } from '../components/PasswordInput';
import { api, errorMessage } from '../lib/api';
import { AdminAuthLayout } from './AdminChrome';

export function SetPasswordForm({ token }: { token: string }) {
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

export function PasswordAdmin() {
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
