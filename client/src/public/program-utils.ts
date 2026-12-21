import type { Program } from '../types';

export function programTypeLabel(program: Pick<Program, 'type' | 'category'>): string {
  if (program.type === 'SUMMIT') return 'Campus Summit';
  if (program.type === 'MASTERCLASS') return 'Masterclass';
  return program.category?.trim() || 'Other';
}

export function programStartingPriceLabel(program: Program): string {
  const tiers = program.pricing_tiers || [];
  if (tiers.length) {
    const startingPrice = Math.min(...tiers.map(tier => Number(tier.price_ghs)));
    return startingPrice === 0
      ? 'From FREE'
      : `From GHS ${startingPrice.toFixed(2)}`;
  }
  return program.is_paid ? `GHS ${Number(program.price_ghs).toFixed(2)}` : 'FREE';
}

export function googleCalendarUrl(program: Program): string | null {
  if (!program.start_date) return null;
  const start = new Date(program.start_date);
  if (Number.isNaN(start.getTime())) return null;
  const end = program.end_date ? new Date(program.end_date) : new Date(start.getTime() + 2 * 60 * 60 * 1000);
  if (Number.isNaN(end.getTime()) || end <= start) return null;
  const format = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const location = [program.venue, program.city].filter(Boolean).join(', ');
  const url = new URL('https://calendar.google.com/calendar/render');
  url.searchParams.set('action', 'TEMPLATE');
  url.searchParams.set('text', program.title);
  url.searchParams.set('dates', `${format(start)}/${format(end)}`);
  if (location) url.searchParams.set('location', location);
  if (program.description) url.searchParams.set('details', program.description);
  return url.href;
}

export function directionsUrl(program: Program): string | null {
  const location = [program.venue, program.city].filter(Boolean).join(', ');
  return location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}` : null;
}
