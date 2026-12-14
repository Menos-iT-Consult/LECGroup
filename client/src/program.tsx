import { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import { directionsUrl, Footer, googleCalendarUrl, Header, PublicPageContentBlocks, RegistrationModal } from './App';
import { VolunteerModal } from './components/VolunteerModal';
import type { ContentSpeaker, PageSettings, PaymentSettings, Program, ProgramAgendaItem, PublicPageContent, Registration } from './types';
import './styles.css';

const api = async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
  const response = await fetch(path, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((data as { error?: string }).error || 'Request failed');
  return data as T;
};

const canonicalSiteUrl = 'https://www.lecgroup.org';

function setMetaTag(attribute: 'name' | 'property', key: string, content: string) {
  let tag = Array.from(document.head.querySelectorAll('meta'))
    .find(candidate => candidate.getAttribute(attribute) === key);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attribute, key);
    document.head.append(tag);
  }
  tag.setAttribute('content', content);
}

function updateProgramMetadata(program: Program) {
  const canonicalUrl = new URL(`/program/?slug=${encodeURIComponent(program.slug)}`, canonicalSiteUrl).toString();
  const description = (program.description?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
    || `${program.type === 'SUMMIT' ? 'Success Africa Summit' : 'LEC Masterclass'} by LEC Group.`)
    .slice(0, 160);
  const fallbackImageUrl = new URL('/images/LEC-logo.png', canonicalSiteUrl).toString();
  let imageUrl = fallbackImageUrl;
  if (program.banner_url) {
    try {
      const candidateImageUrl = new URL(program.banner_url, canonicalSiteUrl);
      if (candidateImageUrl.protocol === 'https:') imageUrl = candidateImageUrl.toString();
    } catch (error) {
      console.error('Unable to create SEO metadata for the program banner', error);
    }
  }

  document.title = `${program.title} | LEC Group`;
  const canonicalLink = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    || document.createElement('link');
  canonicalLink.rel = 'canonical';
  canonicalLink.href = canonicalUrl;
  if (!canonicalLink.isConnected) document.head.append(canonicalLink);

  setMetaTag('name', 'description', description);
  setMetaTag('name', 'robots', program.status === 'DRAFT' ? 'noindex, nofollow' : 'index, follow');
  setMetaTag('property', 'og:type', 'website');
  setMetaTag('property', 'og:site_name', 'LEC Group');
  setMetaTag('property', 'og:title', document.title);
  setMetaTag('property', 'og:description', description);
  setMetaTag('property', 'og:url', canonicalUrl);
  setMetaTag('property', 'og:image', imageUrl);
  setMetaTag('property', 'og:image:alt', `${program.title} | LEC Group`);
  setMetaTag('name', 'twitter:card', 'summary_large_image');
  setMetaTag('name', 'twitter:title', document.title);
  setMetaTag('name', 'twitter:description', description);
  setMetaTag('name', 'twitter:image', imageUrl);

  const schemaId = 'program-event-structured-data';
  let schema = document.getElementById(schemaId) as HTMLScriptElement | null;
  const locationName = program.venue?.trim() || program.city?.trim();
  const startDate = program.start_date && Number.isFinite(Date.parse(program.start_date))
    ? program.start_date
    : undefined;
  if (program.status !== 'OPEN' || !locationName || !startDate) {
    schema?.remove();
    return;
  }

  const price = Number(program.price_ghs);
  const eventData = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: program.title,
    description,
    startDate,
    endDate: program.end_date && Number.isFinite(Date.parse(program.end_date)) ? program.end_date : undefined,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: {
      '@type': 'Place',
      name: locationName,
      address: {
        '@type': 'PostalAddress',
        addressLocality: program.city || undefined,
        addressCountry: 'GH'
      }
    },
    image: [imageUrl],
    url: canonicalUrl,
    organizer: {
      '@type': 'Organization',
      name: 'LEC Group',
      url: `${canonicalSiteUrl}/`
    },
    offers: Number.isFinite(price) ? {
      '@type': 'Offer',
      price: program.is_paid ? price : 0,
      priceCurrency: 'GHS',
      availability: program.remaining_seats === 0
        ? 'https://schema.org/SoldOut'
        : 'https://schema.org/InStock',
      url: canonicalUrl
    } : undefined
  };
  if (!schema) {
    schema = document.createElement('script');
    schema.id = schemaId;
    schema.type = 'application/ld+json';
    document.head.append(schema);
  }
  schema.textContent = JSON.stringify(eventData).replace(/</g, '\\u003c');
}

function markProgramUnavailable(notFound: boolean) {
  document.title = notFound ? 'Program Not Found | LEC Group' : 'Program Details | LEC Group';
  setMetaTag('name', 'robots', 'noindex, nofollow');
}

function ProgramDetail() {
  const slug = new URLSearchParams(window.location.search).get('slug') || '';
  const [program, setProgram] = useState<(Program & { speakers?: ContentSpeaker[] }) | null>(null);
  const [programLoading, setProgramLoading] = useState(true);
  const [programError, setProgramError] = useState<string | null>(null);
  const [settings, setSettings] = useState<PaymentSettings>({});
  const [pageSettings, setPageSettings] = useState<PageSettings>({});
  const [content, setContent] = useState<PublicPageContent>({});
  const [agenda, setAgenda] = useState<ProgramAgendaItem[]>([]);
  const [selected, setSelected] = useState<Program | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [waitingSent, setWaitingSent] = useState(false);
  const [volunteerOpen, setVolunteerOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setProgramLoading(true);
    setProgramError(null);
    if (slug) {
      api<Program & { speakers?: ContentSpeaker[] }>(`/api/programs/${slug}`)
        .then(result => {
          if (active) {
            updateProgramMetadata(result);
            setProgram(result);
          }
        })
        .catch(error => {
          if (!active) return;
          setProgram(null);
          const notFound = error instanceof Error && error.message === 'Program not found';
          markProgramUnavailable(notFound);
          setProgramError(notFound ? 'Program not found' : 'Unable to load this program.');
        })
        .finally(() => {
          if (active) setProgramLoading(false);
        });
    } else {
      setProgram(null);
      markProgramUnavailable(true);
      setProgramError('Program not found');
      setProgramLoading(false);
    }
    api<PaymentSettings>('/api/settings/payment').then(setSettings).catch(() => {});
    api<PageSettings>('/api/settings/pages').then(setPageSettings).catch(() => {});
    api<PublicPageContent>('/api/content/home').then(setContent).catch(() => {});
    if (slug) api<{ agenda: typeof agenda }>(`/api/programs/${slug}/agenda`).then(result => setAgenda(result.agenda)).catch(() => {});
    return () => { active = false; };
  }, [slug]);

  const joinWaitingList = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await api('/api/waiting-list', {
      method: 'POST',
      body: JSON.stringify({
        program_id: program?.id,
        full_name: String(form.get('full_name') || ''),
        email: String(form.get('email') || ''),
        phone: String(form.get('phone') || '')
      })
    });
    setWaitingSent(true);
  };

  if (programLoading) {
    return (
      <div>
        <Header />
        <main className="mx-auto max-w-7xl px-5 py-16" role="status" aria-busy="true">
          <span className="sr-only">Loading program details</span>
          <div className="grid animate-pulse gap-8 md:grid-cols-[1.2fr_.8fr]">
            <div className="space-y-5">
              <div className="h-4 w-32 rounded bg-slate-200" />
              <div className="h-12 w-4/5 rounded bg-slate-200" />
              <div className="h-5 w-48 rounded bg-slate-200" />
            </div>
            <div className="h-72 rounded-3xl bg-slate-100" />
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!program) {
    const notFound = programError === 'Program not found';
    return <div><Header /><main className="mx-auto max-w-3xl px-5 py-20 text-center"><h1 className="section-title">{notFound ? 'Program not found' : 'Unable to load program'}</h1><p className="mt-4 text-slate-600">{notFound ? 'This program could not be found.' : 'We could not load this program. Please try again.'}</p><a className="btn btn-primary mt-6" href="/programs/">View programs</a></main><Footer /></div>;
  }

  const banner = program.banner_url || (program.type === 'SUMMIT' ? '/images/summit-2026.png' : '/images/campus-impact.png');
  return (
    <div>
      <Header />
      <section className="hero-section program-detail-hero text-white">
        <div className="relative z-10 mx-auto grid max-w-7xl gap-8 px-5 py-16 md:grid-cols-[1.2fr_.8fr] md:py-20">
          <div>
            <p className="hero-kicker">{program.type === 'SUMMIT' ? 'Campus Summit' : 'LEC Masterclass'}</p>
            <h1 className="hero-title mt-6">{program.title}</h1>
            <div className="mt-6 flex flex-wrap gap-5 text-white/80">
              <span className="flex items-center gap-2"><CalendarDays size={18}/>{program.date_display}</span>
              <span className="flex items-center gap-2"><MapPin size={18}/>{program.city}{program.venue ? ` • ${program.venue}` : ''}</span>
            </div>
            <div className="mt-5 flex flex-wrap gap-4 text-sm font-bold text-[#f2c94c]">
              {googleCalendarUrl(program) && <a href={googleCalendarUrl(program)!} target="_blank" rel="noopener noreferrer" className="hover:underline">Add to calendar</a>}
              {directionsUrl(program) && <a href={directionsUrl(program)!} target="_blank" rel="noopener noreferrer" className="hover:underline">Get directions</a>}
              <button type="button" className="hover:underline" onClick={async () => {
                const url = new URL(`/api/share/program/${encodeURIComponent(program.slug)}`, window.location.origin).toString();
                if (navigator.share) await navigator.share({ title: program.title, text: program.description || program.title, url });
                else await navigator.clipboard.writeText(url);
              }}>Share program</button>
            </div>
          </div>
          <img src={banner} alt={program.title} loading="eager" fetchPriority="high" decoding="async" className="h-72 w-full rounded-3xl object-cover shadow-2xl md:h-full" />
        </div>
      </section>
      <main className="mx-auto max-w-7xl px-5 py-16">
        <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
          <div>
            <h2 className="section-title">About this experience</h2>
            <p className="mt-5 max-w-3xl text-lg leading-8 text-slate-600">{program.description}</p>
          </div>
          <aside className="card h-fit p-6">
            <p className="text-sm text-slate-500">{program.type === 'MASTERCLASS' ? 'Application' : 'Registration'}</p>
            <div className="mt-2 text-3xl font-black text-emerald-950">{program.is_paid ? `GHS ${Number(program.price_ghs).toFixed(2)}` : 'FREE'}</div>
            <p className="mt-3 text-sm text-slate-600">{Number(program.remaining_seats || 0)} seats remaining</p>
            {Number(program.remaining_seats || 0) > 0 ? (
              <button onClick={() => setSelected(program)} className="btn btn-primary mt-5 w-full">{program.type === 'MASTERCLASS' ? 'Apply Now' : 'Register Now'} <ArrowRight size={17}/></button>
            ) : (
              <>
                <button onClick={() => setWaiting(value => !value)} className="btn btn-gold mt-5 w-full">Join Waiting List</button>
                {waiting && (
                  waitingSent ? <div className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm font-bold text-emerald-800">You have joined the waiting list.</div> :
                  <form onSubmit={joinWaitingList} className="mt-4 grid gap-2">
                    <input className="input" name="full_name" placeholder="Full name" required />
                    <input className="input" name="email" type="email" placeholder="Email" required />
                    <input className="input" name="phone" placeholder="Phone" required />
                    <button className="btn btn-primary">Join List</button>
                  </form>
                )}
              </>
            )}
            {program.type === 'SUMMIT' && (
              <button
                type="button"
                onClick={() => setVolunteerOpen(true)}
                className="btn btn-outline mt-3 w-full"
              >
                Volunteer for this program
              </button>
            )}
          </aside>
        </div>
      </main>
      <PublicPageContentBlocks content={content} settings={pageSettings} pageKey="program_detail" agenda={agenda} speakers={program.speakers || []} />
      <Footer />
      {selected && <RegistrationModal program={selected} settings={settings} onClose={() => setSelected(null)} />}
      {volunteerOpen && program.type === 'SUMMIT' && <VolunteerModal program={program} settings={settings} onClose={() => setVolunteerOpen(false)} />}
    </div>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Root element was not found');
createRoot(root).render(<ProgramDetail />);
