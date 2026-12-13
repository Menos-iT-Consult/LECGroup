import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Footer, Header } from '../components/SiteChrome';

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
            ? (metadata.terms || 'By using this website and registering for LEC Group programs, you agree to provide accurate information and follow event rules. Program terms, refunds and cancellation policies may vary by event, including Success Africa Summit.')
            : (metadata.privacy_policy || 'LEC Group collects the information you submit for registration, volunteer applications, partnerships, payment verification and event communication. By registering, you automatically consent to receive event-related SMS messages and LEC Group updates. Volunteer application details are used to review applications and coordinate program staffing. We protect submitted data and do not sell personal information. You may request access, correction or deletion by contacting the LEC Group team.')}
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
