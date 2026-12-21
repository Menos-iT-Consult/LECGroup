import { ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import type { Program } from '../types';
import { directionsUrl, googleCalendarUrl, programStartingPriceLabel, programTypeLabel } from './program-utils';

export function ProgramCard({
  program,
  fallbackBanner
}: {
  program: Program;
  fallbackBanner: string;
}) {
  const capacity = Number(program.capacity);
  const remainingValue = Number(program.remaining_seats);
  const hasSeatData = Number.isFinite(capacity)
    && capacity > 0
    && program.remaining_seats !== undefined
    && Number.isFinite(remainingValue);
  const remaining = hasSeatData ? Math.max(0, Math.min(capacity, remainingValue)) : null;
  const registered = remaining === null ? null : capacity - remaining;
  const percent = registered === null ? 0 : (registered / capacity) * 100;
  const detailsUrl = `/program/?slug=${encodeURIComponent(program.slug)}`;
  return (
    <article
      className="card program-card"
      role="link"
      tabIndex={0}
      aria-label={`View details for ${program.title}`}
      onClick={event => {
        if ((event.target as HTMLElement).closest('a, button')) return;
        window.location.href = detailsUrl;
      }}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          window.location.href = detailsUrl;
        }
      }}
    >
      <div
        className="program-art p-5 text-white"
        style={{ backgroundImage: `linear-gradient(180deg, rgba(11,42,32,.08), rgba(11,42,32,.9)), url("${program.banner_url || fallbackBanner}")` }}
      >
        <div className="badge absolute right-4 top-4 bg-[#f2c94c] text-[#12372a]">{programTypeLabel(program)}</div>
        <div className="absolute bottom-5 left-5 right-5 display-font text-[1.8rem] leading-[.95] uppercase">{program.title}</div>
      </div>
      <div className="p-5">
        <div className="mb-3 flex flex-wrap gap-3 text-sm text-slate-500">
          <span className="flex items-center gap-1"><CalendarDays size={15}/>{program.date_display}</span>
          <span className="flex items-center gap-1"><MapPin size={15}/>{program.city}</span>
        </div>
        <p className="min-h-12 text-sm text-slate-600">{program.description}</p>
        <div className="mt-5">
          <div className="mb-2 flex justify-between text-xs font-bold">
            <span>{registered === null ? 'Seat count unavailable' : `${registered} of ${capacity} seats taken`}</span>
            <span className={program.is_paid || program.pricing_tiers?.some(tier => Number(tier.price_ghs) > 0) ? 'text-amber-600' : 'text-emerald-700'}>{programStartingPriceLabel(program)}</span>
          </div>
          {registered !== null && (
            <div
              className="h-2 overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-label={`${program.title} capacity`}
              aria-valuemin={0}
              aria-valuemax={capacity}
              aria-valuenow={registered}
              aria-valuetext={`${registered} of ${capacity} seats taken`}
            >
              <div className="h-full rounded-full bg-emerald-600" style={{ width: `${percent}%` }} />
            </div>
          )}
        </div>
        {(program.registration_enabled !== false || (program.type !== 'MASTERCLASS' && program.volunteer_enabled !== false)) && (
          <div className={`mt-5 grid gap-2 ${program.registration_enabled !== false && program.type !== 'MASTERCLASS' && program.volunteer_enabled !== false ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {program.type !== 'MASTERCLASS' && program.volunteer_enabled !== false && <a href={`/${encodeURIComponent(program.slug)}/volunteer`} className="btn btn-outline px-3">Volunteer</a>}
            {program.registration_enabled !== false && <a href={`/${encodeURIComponent(program.slug)}/register`} className="btn btn-primary px-3">{program.type === 'MASTERCLASS' ? 'Apply' : 'Register'} <ArrowRight size={17}/></a>}
          </div>
        )}
        {(googleCalendarUrl(program) || directionsUrl(program)) && <div className="mt-3 flex flex-wrap gap-4 text-xs font-bold text-emerald-800">
          {googleCalendarUrl(program) && <a href={googleCalendarUrl(program)!} target="_blank" rel="noopener noreferrer" className="hover:underline">Add to calendar</a>}
          {directionsUrl(program) && <a href={directionsUrl(program)!} target="_blank" rel="noopener noreferrer" className="hover:underline">Get directions</a>}
        </div>}
      </div>
    </article>
  );
}
