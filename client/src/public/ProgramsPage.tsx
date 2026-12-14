import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../lib/api';
import { Footer, Header } from '../components/SiteChrome';
import { VolunteerModal } from '../components/VolunteerModal';
import type { PageSettings, PaymentSettings, Program, PublicPageContent } from '../types';
import { ProgramCard } from './ProgramCard';
import { PublicPageContentBlocks } from './PublicPageContentBlocks';
import { RegistrationModal } from './RegistrationModal';

export function ProgramsPage({ masterclasses = false }: { masterclasses?: boolean }) {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [settings, setSettings] = useState<PaymentSettings>({});
  const [selected, setSelected] = useState<Program | null>(null);
  const [volunteerProgram, setVolunteerProgram] = useState<Program | null>(null);
  const [search, setSearch] = useState<string>('');
  const [pageSettings, setPageSettings] = useState<PageSettings>({});
  const [content, setContent] = useState<PublicPageContent>({});

  useEffect(() => {
    api<Program[]>('/api/programs').then(setPrograms).catch(console.error);
    api<PaymentSettings>('/api/settings/payment').then(setSettings).catch(console.error);
    api<PageSettings>('/api/settings/pages').then(setPageSettings).catch(console.error);
    if (!masterclasses) api<PublicPageContent>('/api/content/home').then(setContent).catch(console.error);
  }, [masterclasses]);

  const shown = programs.filter(program => {
    const matchesType = masterclasses ? program.type === 'MASTERCLASS' : program.type === 'SUMMIT';
    const term = search.trim().toLocaleLowerCase();
    const matchesSearch = !term || [program.title, program.description, program.venue, program.city, program.category].some(value => value?.toLocaleLowerCase().includes(term));
    return matchesType && matchesSearch;
  });

  return (
    <div>
      <Header />
      <section className={masterclasses ? 'hero-section masterclasses-hero text-white' : 'hero-section programs-hero text-white'}>
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-16 md:py-20">
          <p className="hero-kicker">{masterclasses ? (pageSettings.masterclasses_kicker || 'Practical training') : (pageSettings.programs_kicker || 'Across Ghana')}</p>
          <h1 className="hero-title mt-6">{masterclasses ? (pageSettings.masterclasses_title || 'LEC Masterclasses') : (pageSettings.programs_title || 'Campus Summits')}</h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-white/75">
            {masterclasses
              ? (pageSettings.masterclasses_description || 'Build practical leadership, career and financial skills through expert-led hands-on learning.')
              : (pageSettings.programs_description || 'Join transformative campus experiences designed to inspire purpose, leadership and action.')}
          </p>
        </div>
      </section>
      <main className="mx-auto max-w-7xl px-5 py-16">
        <div className="mb-8">
          <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">{masterclasses ? 'Discover & Apply' : 'Discover & Register'}</p>
          <h2 className="section-title mt-3">{masterclasses ? 'Available Masterclasses' : 'Upcoming Campus Programs'}</h2>
          <label className="relative mt-5 block max-w-md"><Search size={17} className="absolute left-3 top-3 text-slate-400" /><span className="sr-only">Search programs</span><input className="input pl-10" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by name, location or topic" /></label>
        </div>
        {shown.length === 0 ? (
          <div className="card p-8 text-center text-slate-600">{search ? 'No programs match your search. Try another name, location, or topic.' : 'No open programs are currently available.'}</div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {shown.map(program => (
              <ProgramCard
                key={program.id}
                program={program}
                fallbackBanner={masterclasses ? '/images/campus-impact.png' : '/images/summit-2026.png'}
                onRegister={setSelected}
                onVolunteer={program => {
                  if (program.type === 'SUMMIT') setVolunteerProgram(program);
                }}
              />
            ))}
          </div>
        )}
      </main>
      {!masterclasses && <PublicPageContentBlocks content={content} settings={pageSettings} pageKey="programs" />}
      <Footer />
      {selected && <RegistrationModal program={selected} settings={settings} onClose={() => setSelected(null)} />}
      {volunteerProgram?.type === 'SUMMIT' && <VolunteerModal program={volunteerProgram} settings={settings} onClose={() => setVolunteerProgram(null)} />}
    </div>
  );
}
