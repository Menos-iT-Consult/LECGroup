import { ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import type { Program } from '../types';
import { directionsUrl, googleCalendarUrl } from './program-utils';

export function ProgramCard({
  program,
  fallbackBanner,
  onRegister,
  onVolunteer
}: {
  program: Program;
  fallbackBanner: string;
  onRegister: (program: Program) => void;
  onVolunteer: (program: Program) => void;
}) {
  const remaining = Number(program.remaining_seats || 0);
  const percent = program.capacity ? Math.max(8, Math.min(100, ((program.capacity - remaining) / program.capacity) * 100)) : 0;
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
        <div className="badge absolute right-4 top-4 bg-[#f2c94c] text-[#12372a]">{program.type === 'SUMMIT' ? 'Campus Summit' : 'Masterclass'}</div>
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
            <span>{remaining} seats remaining</span>
            <span className={program.is_paid ? 'text-amber-600' : 'text-emerald-700'}>{program.is_paid ? `GHS ${Number(program.price_ghs).toFixed(2)}` : 'FREE'}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${percent}%` }} /></div>
        </div>
        <div className={`mt-5 grid gap-2 ${program.type === 'SUMMIT' ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {program.type === 'SUMMIT' && <button type="button" onClick={() => onVolunteer(program)} className="btn btn-outline px-3">Volunteer</button>}
          <button onClick={() => onRegister(program)} className="btn btn-primary px-3">{program.type === 'MASTERCLASS' ? 'Apply' : 'Register'} <ArrowRight size={17}/></button>
        </div>
        {(googleCalendarUrl(program) || directionsUrl(program)) && <div className="mt-3 flex flex-wrap gap-4 text-xs font-bold text-emerald-800">
          {googleCalendarUrl(program) && <a href={googleCalendarUrl(program)!} target="_blank" rel="noopener noreferrer" className="hover:underline">Add to calendar</a>}
          {directionsUrl(program) && <a href={directionsUrl(program)!} target="_blank" rel="noopener noreferrer" className="hover:underline">Get directions</a>}
        </div>}
      </div>
    </article>
  );
}
