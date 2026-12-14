import { useEffect, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { Footer, Header } from '../components/SiteChrome';
import { VolunteerModal } from '../components/VolunteerModal';
import type { PageSettings, PaymentSettings, Program, ProgramType, PublicPageContent } from '../types';
import { PublicPageContentBlocks } from './PublicPageContentBlocks';
import { RegistrationModal } from './RegistrationModal';
import { ProgramCard } from './ProgramCard';

export function PublicPortal() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [settings, setSettings] = useState<PaymentSettings>({});
  const [filter, setFilter] = useState<'ALL' | ProgramType>('ALL');
  const [search, setSearch] = useState<string>('');
  const [selected, setSelected] = useState<Program | null>(null);
  const [volunteerProgram, setVolunteerProgram] = useState<Program | null>(null);
  const [pageSettings, setPageSettings] = useState<PageSettings>({});
  const [content, setContent] = useState<PublicPageContent>({});
  const [programsLoading, setProgramsLoading] = useState(true);
  const [programsError, setProgramsError] = useState('');
  useEffect(() => {
    api<Program[]>('/api/programs')
      .then(setPrograms)
      .catch(error => {
        console.error(error);
        setProgramsError(errorMessage(error));
      })
      .finally(() => setProgramsLoading(false));
    api<PaymentSettings>('/api/settings/payment').then(setSettings).catch(console.error);
    api<PageSettings>('/api/settings/pages').then(setPageSettings).catch(console.error);
    api<PublicPageContent>('/api/content/home').then(setContent).catch(console.error);
  }, []);
  const shown = programs.filter(program => {
    const matchesType = filter === 'ALL' || (filter === 'SUMMIT' ? program.type === 'SUMMIT' : program.type === 'MASTERCLASS');
    const term = search.trim().toLocaleLowerCase();
    const matchesSearch = !term || [program.title, program.description, program.venue, program.city, program.category].some(value => value?.toLocaleLowerCase().includes(term));
    return matchesType && matchesSearch;
  });
  return (
    <div>
      <Header />
      <section className="hero-section home-hero text-white">
        <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-12 px-5 py-18 md:grid-cols-[1.35fr_.65fr] md:py-24">
          <div>
            <div className="hero-kicker">{pageSettings.home_kicker || '20+ years of empowerment across Africa'}</div>
            <h1 className="hero-title mt-7">{pageSettings.home_title || 'Inspiring Greatness'}</h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-white/78">{pageSettings.home_description || 'Practical lessons, career insight and transformative mentorship from people with success stories.'}</p>
            <div className="mt-9 flex flex-wrap gap-3"><a href="/programs/" className="btn btn-gold">Explore Programs <ArrowRight size={18}/></a><a href="/partner/" className="btn border border-white/35 text-white">Become a Partner</a></div>
          </div>
          <div className="impact-panel grid grid-cols-2">
            {[['20+','Years'],['10K+','Young Leaders'],['10+','Regions'],['2027','Next Edition']].map(([number,label]) => (
              <div key={label} className="impact-stat">
                <div className="display-font text-4xl text-[#f2c94c]">{number}</div>
                <div className="mt-2 text-sm font-bold text-white/70">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section id="programs" className="mx-auto max-w-7xl px-5 py-16">
        <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div><p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">Discover &amp; Register</p><h2 className="section-title mt-3">Upcoming Experiences</h2></div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative block w-full sm:max-w-xs"><Search size={17} className="absolute left-3 top-3 text-slate-400" /><span className="sr-only">Search programs</span><input className="input pl-10" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search experiences" /></label>
            <div className="flex flex-wrap gap-2">{([['ALL','All Programs'],['SUMMIT','Campus Summits'],['MASTERCLASS','Masterclasses']] as const).map(([value,label]) => <button key={value} onClick={() => setFilter(value)} className={`rounded-full px-4 py-2 text-sm font-bold ${filter === value ? 'emerald text-white' : 'border border-[#d5dad5] bg-white text-slate-600'}`}>{label}</button>)}</div>
          </div>
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {programsLoading ? (
            <div className="program-loading-grid" role="status" aria-label="Loading programs">
              {Array.from({ length: 3 }, (_, index) => (
                <div key={index} className="card program-skeleton animate-pulse" aria-hidden="true">
                  <div className="h-48 bg-slate-200" />
                  <div className="grid gap-3 p-5">
                    <div className="h-3 w-1/3 rounded bg-slate-200" />
                    <div className="h-6 w-4/5 rounded bg-slate-200" />
                    <div className="h-3 w-full rounded bg-slate-100" />
                    <div className="h-3 w-2/3 rounded bg-slate-100" />
                    <div className="mt-2 h-10 w-32 rounded-full bg-slate-200" />
                  </div>
                </div>
              ))}
            </div>
          ) : programsError ? (
            <div className="card col-span-full p-6 text-sm text-red-700" role="alert">
              Programs could not be loaded. {programsError}
            </div>
          ) : shown.length ? shown.map(program => (
              <ProgramCard
                key={program.id}
                program={program}
                fallbackBanner={program.type === 'SUMMIT' ? '/images/summit-2026.png' : '/images/campus-impact.png'}
                onRegister={setSelected}
                onVolunteer={program => {
                  if (program.type === 'SUMMIT') setVolunteerProgram(program);
                }}
              />
            )) : (
            <div className="card col-span-full p-6 text-sm text-slate-600">
              {programs.length ? 'No programs match your search or filters.' : 'There are no upcoming programs at the moment.'}
            </div>
          )}
        </div>
      </section>
      <PublicPageContentBlocks content={content} settings={pageSettings} pageKey="home" />
      <Footer />
      {selected && <RegistrationModal program={selected} settings={settings} onClose={() => setSelected(null)} />}
      {volunteerProgram?.type === 'SUMMIT' && <VolunteerModal program={volunteerProgram} settings={settings} onClose={() => setVolunteerProgram(null)} />}
    </div>
  );
}
