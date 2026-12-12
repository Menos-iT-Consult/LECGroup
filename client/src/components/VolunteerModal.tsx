import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { Program } from '../types';

export function VolunteerModal({ program, onClose }: { program: Program; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api('/api/volunteer-applications', {
        method: 'POST',
        body: JSON.stringify({
          program_id: program.id,
          full_name: String(form.get('full_name') || ''),
          email: String(form.get('email') || ''),
          phone: String(form.get('phone') || ''),
          preferred_role: String(form.get('preferred_role') || ''),
          availability: String(form.get('availability') || ''),
          experience: String(form.get('experience') || ''),
          motivation: String(form.get('motivation') || '')
        })
      });
      setSent(true);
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
              <b>Application received.</b>
              <p className="mt-2 text-sm">Our team will review it and email you with an update.</p>
            </div>
            <button type="button" className="btn btn-primary mt-5 w-full" onClick={onClose}>Done</button>
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-3 p-5" aria-label="Volunteer application">
            {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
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
            <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Submitting...' : 'Submit volunteer application'}</button>
            <p className="text-xs leading-5 text-slate-500">Applications are reviewed by the program team. You will receive an email with their decision.</p>
          </form>
        )}
      </section>
    </div>
  );
}
