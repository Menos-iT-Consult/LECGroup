import { useEffect, useState } from 'react';
import { api, errorMessage } from '../lib/api';
import { Footer, Header } from '../components/SiteChrome';
import { VolunteerApplicationForm } from '../components/VolunteerApplicationForm';
import { RegistrationForm } from './RegistrationForm';
import type { PaymentSettings, Program } from '../types';

export function RegisterPage() {
  const [program, setProgram] = useState<Program | null>(null);
  const [settings, setSettings] = useState<PaymentSettings>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const pathParts = window.location.pathname.split('/').filter(Boolean);
  const slug = pathParts[pathParts.length - 1] === 'register'
    ? pathParts[pathParts.length - 2]
    : null;

  useEffect(() => {
    let active = true;
    if (!slug) {
      setError('Program not found');
      setLoading(false);
      return () => { active = false; };
    }

    Promise.all([
      api<Program>(`/api/programs/${encodeURIComponent(slug)}`),
      api<PaymentSettings>('/api/settings/payment')
    ])
      .then(([loadedProgram, paymentSettings]) => {
        if (!active) return;
        setProgram(loadedProgram);
        setSettings(paymentSettings);
      })
      .catch(loadError => {
        if (active) setError(errorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [slug]);

  if (!loading && program && program.registration_enabled === false) {
    return (
      <div>
        <Header />
        <main className="mx-auto max-w-3xl px-5 py-20 text-center">
          <h1 className="section-title">Registration is unavailable</h1>
          <p className="mt-4 text-slate-600">This program is not accepting registrations or applications.</p>
          <a href={`/program/?slug=${encodeURIComponent(program.slug)}`} className="btn btn-primary mt-6">Back to program</a>
        </main>
        <Footer />
      </div>
    );
  }

  if (loading || error || !program) {
    return (
      <div>
        <Header />
        <main className="mx-auto max-w-3xl px-5 py-20 text-center">
          <h1 className="section-title">{loading ? 'Loading program form' : error === 'Program not found' ? 'Program not found' : 'Unable to load program'}</h1>
          <p className="mt-4 text-slate-600">
            {loading ? 'Please wait while we load the program details.' : error === 'Program not found' ? 'This program could not be found or is no longer available.' : `We could not load this program. ${error}`}
          </p>
          <a href="/programs/" className="btn btn-primary mt-6">View programs</a>
        </main>
        <Footer />
      </div>
    );
  }

  return <RegistrationForm program={program} settings={settings} />;
}

export function VolunteerPage() {
  const [program, setProgram] = useState<Program | null>(null);
  const [settings, setSettings] = useState<PaymentSettings>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const pathParts = window.location.pathname.split('/').filter(Boolean);
  const slug = pathParts[pathParts.length - 1] === 'volunteer'
    ? pathParts[pathParts.length - 2]
    : null;

  useEffect(() => {
    let active = true;
    if (!slug) {
      setError('Program not found');
      setLoading(false);
      return () => { active = false; };
    }

    Promise.all([
      api<Program>(`/api/programs/${encodeURIComponent(slug)}`),
      api<PaymentSettings>('/api/settings/payment')
    ])
      .then(([loadedProgram, paymentSettings]) => {
        if (!active) return;
        setProgram(loadedProgram);
        setSettings(paymentSettings);
      })
      .catch(loadError => {
        if (active) setError(errorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [slug]);

  if (!loading && program && (program.type === 'MASTERCLASS' || program.volunteer_enabled === false)) {
    return (
      <div>
        <Header />
        <main className="mx-auto max-w-3xl px-5 py-20 text-center">
          <h1 className="section-title">Volunteer applications unavailable</h1>
          <p className="mt-4 text-slate-600">{program.type === 'MASTERCLASS' ? 'Masterclasses do not accept volunteer applications.' : 'Volunteer applications are not enabled for this program.'}</p>
          <a href={`/program/?slug=${encodeURIComponent(program.slug)}`} className="btn btn-primary mt-6">Back to program</a>
        </main>
        <Footer />
      </div>
    );
  }

  if (loading || error || !program) {
    return (
      <div>
        <Header />
        <main className="mx-auto max-w-3xl px-5 py-20 text-center">
          <h1 className="section-title">{loading ? 'Loading volunteer application' : error === 'Program not found' ? 'Program not found' : 'Unable to load program'}</h1>
          <p className="mt-4 text-slate-600">
            {loading ? 'Please wait while we load the program details.' : error === 'Program not found' ? 'This program could not be found or is no longer available.' : `We could not load this program. ${error}`}
          </p>
          <a href="/programs/" className="btn btn-primary mt-6">View programs</a>
        </main>
        <Footer />
      </div>
    );
  }

  return <VolunteerApplicationForm program={program} settings={settings} />;
}
