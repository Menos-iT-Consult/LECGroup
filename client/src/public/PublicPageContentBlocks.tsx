import { ArrowRight } from 'lucide-react';
import type { ContentSpeaker, PageSettings, ProgramAgendaItem, PublicPageContent } from '../types';

export function PublicPageContentBlocks({ content, settings, pageKey, agenda, speakers }: {
  content: PublicPageContent;
  settings: PageSettings;
  pageKey: 'home' | 'programs' | 'program_detail';
  agenda?: ProgramAgendaItem[];
  speakers?: ContentSpeaker[];
}) {
  const agendaRows = agenda
    ? agenda.map(item => ({ id: item.id, time: item.time_label, title: item.title, extra: [item.speaker_name, item.description].filter(Boolean).join(' · ') }))
    : (content.itinerary || []).map(item => ({ id: item.id, time: [item.date_label, item.time_label].filter(Boolean).join(' · '), title: item.title, extra: item.venue || '' }));
  const speakerRows = speakers?.length ? speakers : content.speakers || [];
  const settingsMap = settings as Record<string, unknown>;
  const setting = (suffix: 'heading' | 'description' | 'button_text' | 'button_url', fallback: string) => {
    const value = settingsMap[`${pageKey}_cta_${suffix}`];
    return typeof value === 'string' && value.trim() ? value : fallback;
  };
  const ctaUrl = setting('button_url', pageKey === 'programs' ? '/partner/' : '/programs/');
  const safeCtaUrl = ctaUrl.startsWith('/') && !ctaUrl.startsWith('//')
    || /^https?:\/\//i.test(ctaUrl)
    || /^mailto:/i.test(ctaUrl)
    ? ctaUrl
    : '/programs/';

  return (
    <>
      {agendaRows.length > 0 && (
        <section className="bg-[#edf4f1] py-16">
          <div className="mx-auto max-w-7xl px-5">
            <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">Plan your experience</p>
            <h2 className="section-title mt-3">{agenda ? 'Event Agenda' : 'Event Schedule'}</h2>
            <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {agendaRows.map(item => <article key={item.id} className="card p-5">
                {item.time && <div className="text-sm font-black text-[#a47a10]">{item.time}</div>}
                <h3 className="mt-2 text-xl">{item.title}</h3>
                {item.extra && <p className="mt-3 text-sm text-slate-600">{item.extra}</p>}
              </article>)}
            </div>
          </div>
        </section>
      )}
      {speakerRows.length > 0 && (
        <section className="mx-auto max-w-7xl px-5 py-16">
          <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">Learn from experience</p>
          <h2 className="section-title mt-3">Featured Speakers</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {speakerRows.map(speaker => <article key={speaker.id} className="card overflow-hidden">
              {speaker.photo_url && <img src={speaker.photo_url} alt={speaker.name} loading="lazy" decoding="async" className="h-52 w-full object-cover" />}
              <div className="p-5">
                <h3 className="text-xl font-black text-emerald-950">{speaker.name}</h3>
                {(speaker.role || speaker.organization) && <p className="mt-1 text-sm text-slate-500">{[speaker.role, speaker.organization].filter(Boolean).join(' · ')}</p>}
                {speaker.topic && <p className="mt-3 text-sm font-bold text-emerald-800">{speaker.topic}</p>}
                {speaker.bio && <p className="mt-3 text-sm leading-6 text-slate-600">{speaker.bio}</p>}
              </div>
            </article>)}
          </div>
        </section>
      )}
      {content.impactStats && content.impactStats.length > 0 && (
        <section className="emerald py-16 text-white">
          <div className="mx-auto max-w-7xl px-5">
            <p className="text-xs font-black uppercase tracking-[.25em] text-[#f2c94c]">Impact so far</p>
            <h2 className="section-title mt-3 !text-white">Creating measurable change</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {content.impactStats.map(stat => <div key={stat.id} className="rounded-2xl border border-white/15 bg-white/10 p-6">
                <div className="display-font text-5xl text-[#f2c94c]">{stat.value}</div><div className="mt-2 text-sm text-white/70">{stat.label}</div>
              </div>)}
            </div>
          </div>
        </section>
      )}
      {content.testimonials && content.testimonials.length > 0 && (
        <section className="mx-auto max-w-7xl px-5 py-16">
          <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">The impact is real</p>
          <h2 className="section-title mt-3">Participant Stories</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {content.testimonials.map(item => <article key={item.id} className="card p-6">
              {item.photo_url && <img src={item.photo_url} alt="" loading="lazy" decoding="async" className="h-16 w-16 rounded-full object-cover" />}
              <blockquote className="testimonial-quote mt-4 text-lg leading-8 text-slate-700">“{item.quote}”</blockquote>
              <div className="mt-5 font-black text-emerald-950">{item.person_name}</div>
              {item.person_role && <div className="text-sm text-slate-500">{item.person_role}</div>}
            </article>)}
          </div>
        </section>
      )}
      {pageKey !== 'home' && content.media && content.media.length > 0 && (
        <section className="bg-white py-16">
          <div className="mx-auto max-w-7xl px-5">
            <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">Moments</p>
            <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
              <h2 className="section-title">Gallery Highlights</h2>
              <a className="font-bold text-emerald-800 underline underline-offset-4" href="/gallery/">View all albums</a>
            </div>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {content.media.slice(0, 6).map(item => <figure key={item.id} className="group overflow-hidden rounded-2xl bg-slate-100">
                <img src={item.image_url} alt={item.title || item.caption || item.category || 'LEC Group event'} loading="lazy" decoding="async" className="h-64 w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
                {(item.title || item.caption) && <figcaption className="p-4"><b>{item.title}</b>{item.caption && <div className="mt-1 text-sm text-slate-500">{item.caption}</div>}</figcaption>}
              </figure>)}
            </div>
          </div>
        </section>
      )}
      {content.sponsors && content.sponsors.length > 0 && (
        <section className="bg-[#f7f8f6] py-14">
          <div className="mx-auto max-w-7xl px-5 text-center">
            <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">With gratitude</p>
            <h2 className="section-title mt-3">Our Partners</h2>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-5">
              {content.sponsors.map(sponsor => {
                const logo = <div className="grid min-h-24 min-w-40 place-items-center rounded-2xl border border-slate-200 bg-white p-5">
                  <img src={sponsor.logo_url} alt={`${sponsor.name} logo`} loading="lazy" decoding="async" className="max-h-14 max-w-44 object-contain" />
                  <span className="mt-2 text-xs font-bold text-slate-500">{sponsor.name}{sponsor.tier ? ` · ${sponsor.tier}` : ''}</span>
                </div>;
                return sponsor.website_url
                  ? <a key={sponsor.id} href={sponsor.website_url} target="_blank" rel="noopener noreferrer" aria-label={`Visit ${sponsor.name}`}>{logo}</a>
                  : <div key={sponsor.id}>{logo}</div>;
              })}
            </div>
          </div>
        </section>
      )}
      {content.faqs && content.faqs.length > 0 && (
        <section className="mx-auto max-w-4xl px-5 py-16">
          <p className="text-xs font-black uppercase tracking-[.25em] text-[#a47a10]">Need to know</p>
          <h2 className="section-title mt-3">Frequently Asked Questions</h2>
          <div className="mt-8 grid gap-3">
            {content.faqs.map(faq => <details key={faq.id} className="card p-5">
              <summary className="cursor-pointer text-lg font-bold text-emerald-950">{faq.question}</summary>
              <p className="mt-3 leading-7 text-slate-600">{faq.answer}</p>
            </details>)}
          </div>
        </section>
      )}
      <section className="emerald py-14 text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-5 px-5 md:flex-row md:items-center">
          <div>
            <h2 className="section-title !text-white">{setting('heading', pageKey === 'programs' ? 'Bring an experience to your campus' : 'Make your next move count')}</h2>
            <p className="mt-3 max-w-2xl text-white/75">{setting('description', 'Join a community building confidence, leadership and practical skills across Africa.')}</p>
          </div>
          <a className="btn btn-gold shrink-0" href={safeCtaUrl}>
            {setting('button_text', pageKey === 'programs' ? 'Partner With Us' : 'Explore Programs')} <ArrowRight size={17}/>
          </a>
        </div>
      </section>
    </>
  );
}
