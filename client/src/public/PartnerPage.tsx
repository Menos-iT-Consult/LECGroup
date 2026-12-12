import { useEffect, useState } from 'react';
import { Footer, Header } from '../components/SiteChrome';
import { api } from '../lib/api';
import type { PageSettings } from '../types';
import { PartnerSection } from './PartnerSection';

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
