import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Briefcase, CalendarDays, GraduationCap, MapPin } from 'lucide-react';
import { Footer, Header } from '../components/SiteChrome';
import { api, errorMessage } from '../lib/api';
import type { CareerOpportunity } from '../types';

type CareerFilter = 'ALL' | CareerOpportunity['opportunity_type'];

const formatDeadline = (value: string | null) => value
  ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${value.slice(0, 10)}T00:00:00Z`))
  : null;

export function CareersPage() {
  const [opportunities, setOpportunities] = useState<CareerOpportunity[]>([]);
  const [filter, setFilter] = useState<CareerFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api<CareerOpportunity[]>('/api/careers')
      .then(setOpportunities)
      .catch(loadError => setError(errorMessage(loadError)))
      .finally(() => setLoading(false));
  }, []);

  const visibleOpportunities = useMemo(
    () => opportunities.filter(item => filter === 'ALL' || item.opportunity_type === filter),
    [filter, opportunities]
  );

  return (
    <div>
      <Header />
      <section className="hero-section careers-hero text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-5 py-16 md:py-20">
          <p className="hero-kicker">Build your future with us</p>
          <h1 className="hero-title mt-6">Careers at LEC Group</h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-white/75">
            Join a team creating opportunities, building leadership and inspiring greatness across Africa.
            Explore current jobs and internships below.
          </p>
        </div>
      </section>
      <main className="mx-auto max-w-7xl px-5 py-14 md:py-20">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="text-sm font-bold uppercase tracking-[.15em] text-amber-700">Opportunities</p>
            <h2 className="section-title mt-3">Find your next step</h2>
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Filter opportunities">
            {([
              ['ALL', 'All opportunities'],
              ['JOB', 'Jobs'],
              ['INTERNSHIP', 'Internships']
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
                className={`rounded-full border px-4 py-2 text-sm font-bold transition ${filter === value ? 'border-[#12372a] bg-[#12372a] text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-700'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="mt-8 rounded-xl bg-red-50 p-4 text-sm text-red-700" role="alert">Career opportunities could not be loaded: {error}</p>}
        {loading && <p className="mt-8 text-slate-500" role="status">Loading opportunities...</p>}
        {!loading && !error && visibleOpportunities.length === 0 && (
          <div className="card mt-8 px-6 py-12 text-center">
            <Briefcase className="mx-auto text-emerald-800" size={32} />
            <h3 className="mt-4 text-xl font-bold text-emerald-950">No open opportunities right now</h3>
            <p className="mt-2 text-slate-600">Please check back soon for new jobs and internships.</p>
          </div>
        )}
        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          {visibleOpportunities.map(opportunity => {
            const isInternship = opportunity.opportunity_type === 'INTERNSHIP';
            const deadline = formatDeadline(opportunity.deadline);
            return (
              <article key={opportunity.id} className="card flex flex-col p-6 md:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-black uppercase tracking-wide ${isInternship ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'}`}>
                    {isInternship ? <GraduationCap size={15} /> : <Briefcase size={15} />}
                    {isInternship ? 'Internship' : 'Job'}
                  </span>
                  {opportunity.work_arrangement && <span className="text-xs font-bold text-slate-500">{opportunity.work_arrangement}</span>}
                </div>
                <h3 className="mt-5 text-2xl font-black text-emerald-950">{opportunity.title}</h3>
                {opportunity.department && <p className="mt-1 font-semibold text-slate-600">{opportunity.department}</p>}
                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-500">
                  {opportunity.location && <span className="inline-flex items-center gap-1.5"><MapPin size={15} />{opportunity.location}</span>}
                  {deadline && <span className="inline-flex items-center gap-1.5"><CalendarDays size={15} />Apply by {deadline}</span>}
                </div>
                {opportunity.summary && <p className="mt-5 font-semibold leading-7 text-slate-700">{opportunity.summary}</p>}
                <p className="mt-3 whitespace-pre-line leading-7 text-slate-600">{opportunity.description}</p>
                {opportunity.requirements && (
                  <div className="mt-5">
                    <h4 className="font-bold text-emerald-950">What we are looking for</h4>
                    <ul className="mt-2 grid gap-2 text-sm leading-6 text-slate-600">
                      {opportunity.requirements.split('\n').filter(line => line.trim()).map((line, index) => (
                        <li key={`${opportunity.id}-requirement-${index}`} className="flex gap-2">
                          <span className="font-black text-amber-700" aria-hidden="true">•</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {opportunity.application_url && (
                  <a
                    className="btn btn-primary mt-7 w-full sm:w-fit"
                    href={opportunity.application_url}
                    target={opportunity.application_url.startsWith('http') ? '_blank' : undefined}
                    rel={opportunity.application_url.startsWith('http') ? 'noopener noreferrer' : undefined}
                  >
                    Apply for this {isInternship ? 'internship' : 'job'} <ArrowRight size={17} />
                  </a>
                )}
              </article>
            );
          })}
        </div>
      </main>
      <Footer />
    </div>
  );
}
