import { useState } from 'react';
import type { FormEvent } from 'react';
import { ImagePicker } from '../components/ImagePicker';
import { api, errorMessage } from '../lib/api';
import type { PageSettings, Program, ProgramPricingTier } from '../types';
import { programTypeLabel } from '../public/program-utils';

export function ProgramAdmin({ programs, refresh }: { programs: Program[]; refresh: () => void }) {
  const [open, setOpen] = useState<boolean>(false);
  const [editing, setEditing] = useState<Program | null>(null);
  const [programType, setProgramType] = useState<Program['type']>('SUMMIT');
  const [pricingTiers, setPricingTiers] = useState<ProgramPricingTier[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');

  const programData = (form: FormData) => {
    const formType = form.get('type');
    const type: Program['type'] = formType === 'MASTERCLASS' || formType === 'OTHER' ? formType : 'SUMMIT';
    const tiers = (JSON.parse(String(form.get('pricing_tiers') || '[]')) as ProgramPricingTier[])
      .map(tier => ({ ...tier, benefits: tier.benefits.map(benefit => benefit.trim()).filter(Boolean) }));
    return {
      title: String(form.get('title') ?? ''),
      type,
      category: String(form.get('category') ?? ''),
      venue: String(form.get('venue') ?? ''),
      city: String(form.get('city') ?? ''),
      date_display: String(form.get('date_display') ?? ''),
      start_date: form.get('start_date') ? new Date(String(form.get('start_date'))).toISOString() : null,
      end_date: form.get('end_date') ? new Date(String(form.get('end_date'))).toISOString() : null,
      capacity: Number(form.get('capacity')),
      price_ghs: Number(form.get('price_ghs') || 0),
      pricing_tiers: tiers,
      registration_enabled: form.has('registration_enabled'),
      volunteer_enabled: type !== 'MASTERCLASS' && form.has('volunteer_enabled'),
      volunteer_fee_enabled: type !== 'MASTERCLASS' && form.has('volunteer_fee_enabled'),
      volunteer_fee_ghs: type !== 'MASTERCLASS' ? Number(form.get('volunteer_fee_ghs') || 0) : 0,
      status: form.get('status') === 'DRAFT' || form.get('status') === 'CLOSED' ? form.get('status') : 'OPEN',
      is_paid: form.has('is_paid') || tiers.some(tier => Number(tier.price_ghs) > 0),
      description: String(form.get('description') ?? ''),
      banner_url: String(form.get('banner_url') ?? ''),
      highlights: String(form.get('highlights') ?? '').split('\n').filter(Boolean)
    };
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api<Program>(editing ? `/api/admin/programs/${editing.id}` : '/api/admin/programs', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify(programData(form))
      });
      setOpen(false);
      setEditing(null);
      setProgramType('SUMMIT');
      refresh();
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (program: Program) => {
    if (!window.confirm(`Delete "${program.title}"? Registrations and related program data will also be removed.`)) return;
    setError('');
    try {
      await api(`/api/admin/programs/${program.id}`, { method: 'DELETE' });
      refresh();
    } catch (deleteError: unknown) {
      setError(errorMessage(deleteError));
    }
  };
  const duplicate = async (program: Program) => {
    setError('');
    try {
      await api(`/api/admin/programs/${program.id}/duplicate`, { method: 'POST' });
      refresh();
    } catch (duplicateError: unknown) {
      setError(errorMessage(duplicateError));
    }
  };
  const visiblePrograms = programs.filter(program =>
    `${program.title} ${program.venue || ''} ${program.city || ''}`.toLowerCase().includes(search.toLowerCase())
  );
  return (
    <div className="mt-5">
      <button onClick={() => { setEditing(null); setPricingTiers([]); setProgramType('SUMMIT'); setOpen(!open); setError(''); }} className="btn btn-primary">{open && !editing ? 'Close Form' : 'Publish New Program'}</button>
      <input className="input mt-4" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search programs" />
      {error && <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}
      {open && (
        <form key={editing?.id || 'new-program'} onSubmit={submit} className="card mt-4 grid gap-3 p-5 md:grid-cols-2">
          <input className="input" name="title" defaultValue={editing?.title} placeholder="Program title" required />
          <select className="input" name="type" defaultValue={editing?.type || 'SUMMIT'} onChange={event => {
            const value = event.target.value;
            setProgramType(value === 'MASTERCLASS' || value === 'OTHER' ? value : 'SUMMIT');
          }}><option value="SUMMIT">SUMMIT</option><option value="MASTERCLASS">MASTERCLASS</option><option value="OTHER">OTHER</option></select>
          <input className="input" name="category" defaultValue={editing?.category || ''} placeholder="Category" />
          <input className="input" name="venue" defaultValue={editing?.venue || ''} placeholder="Venue" /><input className="input" name="city" defaultValue={editing?.city || ''} placeholder="City" />
          <input className="input" name="date_display" defaultValue={editing?.date_display || ''} placeholder="Date display (e.g. 12 August 2027)" /><input className="input" name="capacity" type="number" defaultValue={editing?.capacity} placeholder="Capacity" required />
          <label className="grid gap-1 text-sm font-bold">Start date &amp; time<input className="input" name="start_date" type="datetime-local" defaultValue={editing?.start_date?.slice(0,16)} /></label>
          <label className="grid gap-1 text-sm font-bold">End date &amp; time<input className="input" name="end_date" type="datetime-local" defaultValue={editing?.end_date?.slice(0,16)} /></label>
          <label className="grid gap-1 text-sm font-bold">Legacy single price (GHS, used when no tiers are configured)<input className="input" name="price_ghs" type="number" min="0" step=".01" defaultValue={editing?.price_ghs} /></label>
          <section className="grid gap-3 md:col-span-2" aria-label="Registration pricing tiers">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold">Registration tiers</h3>
                <p className="text-sm text-slate-500">Add paid and free options. Applicants choose one tier and see its benefits.</p>
                <p className="text-xs text-slate-500">When converting a paid program, its current price is retained as a Standard tier on the first add.</p>
              </div>
              <button type="button" className="btn btn-outline py-2" onClick={() => setPricingTiers(current => {
                const newTier: ProgramPricingTier = { id: crypto.randomUUID(), name: '', price_ghs: 0, benefits: [] };
                if (current.length || !editing?.is_paid || Number(editing.price_ghs) <= 0) return [...current, newTier];
                return [
                  { id: crypto.randomUUID(), name: 'Standard', price_ghs: editing.price_ghs, benefits: [] },
                  newTier
                ];
              })}>Add tier</button>
            </div>
            <input type="hidden" name="pricing_tiers" value={JSON.stringify(pricingTiers)} />
            {pricingTiers.map((tier, index) => (
              <div key={tier.id} className="grid gap-3 rounded-xl border border-slate-200 p-4 md:grid-cols-2">
                <label className="grid gap-1 text-sm font-bold">
                  Tier name
                  <input className="input" value={tier.name} maxLength={100} placeholder="e.g. Standard" required onChange={event => setPricingTiers(current => current.map(item => item.id === tier.id ? { ...item, name: event.target.value } : item))} />
                </label>
                <label className="grid gap-1 text-sm font-bold">
                  Price (GHS)
                  <input className="input" type="number" min="0" step=".01" value={tier.price_ghs} required onChange={event => setPricingTiers(current => current.map(item => item.id === tier.id ? { ...item, price_ghs: event.target.value } : item))} />
                  <span className="font-normal text-slate-500">Enter 0 for a free tier.</span>
                </label>
                <label className="grid gap-1 text-sm font-bold md:col-span-2">
                  Benefits (one per line)
                  <textarea className="input" rows={3} value={tier.benefits.join('\n')} placeholder={'Event access\nCertificate'} onChange={event => setPricingTiers(current => current.map(item => item.id === tier.id ? { ...item, benefits: event.target.value.split('\n') } : item))} />
                </label>
                <button type="button" className="btn btn-outline py-2 text-red-700 md:col-span-2 md:justify-self-end" aria-label={`Remove ${tier.name || `tier ${index + 1}`}`} onClick={() => setPricingTiers(current => current.filter(item => item.id !== tier.id))}>Remove tier</button>
              </div>
            ))}
          </section>
          <div className="md:col-span-2"><ImagePicker name="banner_url" label="Program banner" defaultValue={editing?.banner_url || ''} required /></div>
          <select className="input" name="status" defaultValue={editing?.status}><option>OPEN</option><option>CLOSED</option><option>DRAFT</option></select>
          <label className="flex items-center gap-2 p-2"><input type="checkbox" name="is_paid" defaultChecked={editing?.is_paid}/> Paid program (automatically enabled by paid tiers)</label>
          <label className="flex items-center gap-2 p-2 md:col-span-2">
            <input type="checkbox" name="registration_enabled" defaultChecked={editing?.registration_enabled !== false} />
            Enable {programType === 'MASTERCLASS' ? 'Apply' : 'Register'} button
          </label>
          {programType !== 'MASTERCLASS' ? (
            <>
              <label className="flex items-center gap-2 p-2 md:col-span-2">
                <input type="checkbox" name="volunteer_enabled" defaultChecked={editing?.volunteer_enabled !== false} />
                Enable Volunteer button
              </label>
              <label className="flex items-center gap-2 p-2 md:col-span-2"><input type="checkbox" name="volunteer_fee_enabled" defaultChecked={editing?.volunteer_fee_enabled === true}/> Require non-refundable volunteer application fee</label>
              <label className="grid gap-1 text-sm font-bold md:col-span-2">Volunteer application fee (GHS)<input className="input" name="volunteer_fee_ghs" type="number" min="0" step=".01" defaultValue={editing?.volunteer_fee_ghs ?? 0} /><span className="font-normal text-slate-500">The fee applies to each volunteer application for this program. Set an amount above zero when enabling it.</span></label>
            </>
          ) : <p className="text-sm text-slate-500 md:col-span-2">Volunteer applications are not available for masterclasses.</p>}
          <textarea className="input md:col-span-2" name="description" defaultValue={editing?.description || ''} placeholder="Description" />
          <textarea className="input md:col-span-2" name="highlights" defaultValue={(editing as Program & { highlights?: string[] })?.highlights?.join('\n') || ''} placeholder="Highlights, one per line" />
          <button className="btn btn-primary md:col-span-2" disabled={busy}>{busy ? 'Saving...' : editing ? 'Save Changes' : 'Publish Program'}</button>
        </form>
      )}
      <div className="mt-5 grid gap-3">{visiblePrograms.map(program => <div key={program.id} className="card flex flex-wrap items-center justify-between gap-3 p-4"><div><b>{program.title}</b><div className="text-sm text-slate-500">{program.venue} • {program.capacity} seats • {program.status}</div><div className="text-sm text-slate-500">{program.type === 'MASTERCLASS' ? 'Volunteer applications: Not available' : `Volunteer fee: ${program.volunteer_fee_enabled ? `GHS ${Number(program.volunteer_fee_ghs || 0).toFixed(2)}` : 'None'}`}</div></div><div className="flex items-center gap-2"><span className="badge bg-emerald-100 text-emerald-700">{programTypeLabel(program)}</span><button className="btn btn-outline py-2" onClick={() => void duplicate(program)}>Duplicate</button><button className="btn btn-outline py-2" onClick={() => { setEditing(program); setPricingTiers(program.pricing_tiers || []); setProgramType(program.type); setOpen(true); setError(''); }}>Edit</button><button className="btn btn-outline py-2 text-red-700" onClick={() => void remove(program)}>Delete</button></div></div>)}</div>
    </div>
  );
}

export function PageSettingsAdmin({ settings, refresh }: { settings: PageSettings; refresh: () => void }) {
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data: PageSettings = {
      home_kicker: String(form.get('home_kicker') ?? ''),
      home_title: String(form.get('home_title') ?? ''),
      home_description: String(form.get('home_description') ?? ''),
      home_cta_heading: String(form.get('home_cta_heading') ?? ''),
      home_cta_description: String(form.get('home_cta_description') ?? ''),
      home_cta_button_text: String(form.get('home_cta_button_text') ?? ''),
      home_cta_button_url: String(form.get('home_cta_button_url') ?? ''),
      programs_kicker: String(form.get('programs_kicker') ?? ''),
      programs_title: String(form.get('programs_title') ?? ''),
      programs_description: String(form.get('programs_description') ?? ''),
      programs_cta_heading: String(form.get('programs_cta_heading') ?? ''),
      programs_cta_description: String(form.get('programs_cta_description') ?? ''),
      programs_cta_button_text: String(form.get('programs_cta_button_text') ?? ''),
      programs_cta_button_url: String(form.get('programs_cta_button_url') ?? ''),
      program_detail_cta_heading: String(form.get('program_detail_cta_heading') ?? ''),
      program_detail_cta_description: String(form.get('program_detail_cta_description') ?? ''),
      program_detail_cta_button_text: String(form.get('program_detail_cta_button_text') ?? ''),
      program_detail_cta_button_url: String(form.get('program_detail_cta_button_url') ?? ''),
      masterclasses_kicker: String(form.get('masterclasses_kicker') ?? ''),
      masterclasses_title: String(form.get('masterclasses_title') ?? ''),
      masterclasses_description: String(form.get('masterclasses_description') ?? ''),
      partner_kicker: String(form.get('partner_kicker') ?? ''),
      partner_title: String(form.get('partner_title') ?? ''),
      partner_description: String(form.get('partner_description') ?? ''),
      partner_heading: String(form.get('partner_heading') ?? ''),
      partner_intro: String(form.get('partner_intro') ?? ''),
      social_facebook: String(form.get('social_facebook') ?? '').trim(),
      social_instagram: String(form.get('social_instagram') ?? '').trim(),
      social_linkedin: String(form.get('social_linkedin') ?? '').trim(),
      social_youtube: String(form.get('social_youtube') ?? '').trim(),
      social_twitter: String(form.get('social_twitter') ?? '').trim(),
      registration_email_subject: String(form.get('registration_email_subject') ?? '').trim(),
      registration_email_heading: String(form.get('registration_email_heading') ?? '').trim(),
      registration_email_preheader: String(form.get('registration_email_preheader') ?? '').trim(),
      registration_email_body: String(form.get('registration_email_body') ?? '').trim(),
      registration_sms_template: String(form.get('registration_sms_template') ?? '').trim(),
      waitlist_email_subject: String(form.get('waitlist_email_subject') ?? '').trim(),
      waitlist_email_heading: String(form.get('waitlist_email_heading') ?? '').trim(),
      waitlist_email_preheader: String(form.get('waitlist_email_preheader') ?? '').trim(),
      waitlist_email_body: String(form.get('waitlist_email_body') ?? '').trim(),
      event_reminder_sms_template: String(form.get('event_reminder_sms_template') ?? '').trim(),
      post_event_sms_template: String(form.get('post_event_sms_template') ?? '').trim()
    };
    await api<PageSettings>('/api/admin/settings/pages', { method: 'PUT', body: JSON.stringify(data) });
    refresh();
  };
  return (
    <form onSubmit={save} className="card mt-5 grid gap-5 p-5">
      <div>
        <h2 className="text-xl font-black text-emerald-950">Home Page</h2>
        <div className="mt-3 grid gap-3">
          <input className="input" name="home_kicker" defaultValue={settings.home_kicker} placeholder="Home kicker" />
          <input className="input" name="home_title" defaultValue={settings.home_title} placeholder="Home heading" />
          <textarea className="input" name="home_description" defaultValue={settings.home_description} placeholder="Home description" rows={3} />
          <div className="grid gap-3 md:grid-cols-2">
            <input className="input" name="home_cta_heading" defaultValue={settings.home_cta_heading} placeholder="Home CTA heading" />
            <input className="input" name="home_cta_button_text" defaultValue={settings.home_cta_button_text} placeholder="Home CTA button text" />
            <textarea className="input" name="home_cta_description" defaultValue={settings.home_cta_description} placeholder="Home CTA description" rows={2} />
            <input className="input" name="home_cta_button_url" defaultValue={settings.home_cta_button_url} placeholder="Home CTA button URL" />
          </div>
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <h2 className="text-xl font-black text-emerald-950">Campus Programs Page</h2>
          <div className="mt-3 grid gap-3">
            <input className="input" name="programs_kicker" defaultValue={settings.programs_kicker} placeholder="Programs kicker" />
            <input className="input" name="programs_title" defaultValue={settings.programs_title} placeholder="Programs heading" />
            <textarea className="input" name="programs_description" defaultValue={settings.programs_description} placeholder="Programs description" rows={3} />
            <input className="input" name="programs_cta_heading" defaultValue={settings.programs_cta_heading} placeholder="Programs CTA heading" />
            <input className="input" name="programs_cta_button_text" defaultValue={settings.programs_cta_button_text} placeholder="Programs CTA button text" />
            <textarea className="input" name="programs_cta_description" defaultValue={settings.programs_cta_description} placeholder="Programs CTA description" rows={2} />
            <input className="input" name="programs_cta_button_url" defaultValue={settings.programs_cta_button_url} placeholder="Programs CTA button URL" />
          </div>
        </div>
        <div>
          <h2 className="text-xl font-black text-emerald-950">Masterclasses Page</h2>
          <div className="mt-3 grid gap-3">
            <input className="input" name="masterclasses_kicker" defaultValue={settings.masterclasses_kicker} placeholder="Masterclasses kicker" />
            <input className="input" name="masterclasses_title" defaultValue={settings.masterclasses_title} placeholder="Masterclasses heading" />
            <textarea className="input" name="masterclasses_description" defaultValue={settings.masterclasses_description} placeholder="Masterclasses description" rows={3} />
          </div>
        </div>
      </div>
      <div>
        <h2 className="text-xl font-black text-emerald-950">Program Detail CTA</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <input className="input" name="program_detail_cta_heading" defaultValue={settings.program_detail_cta_heading} placeholder="Program detail CTA heading" />
          <input className="input" name="program_detail_cta_button_text" defaultValue={settings.program_detail_cta_button_text} placeholder="Program detail CTA button text" />
          <textarea className="input" name="program_detail_cta_description" defaultValue={settings.program_detail_cta_description} placeholder="Program detail CTA description" rows={2} />
          <input className="input" name="program_detail_cta_button_url" defaultValue={settings.program_detail_cta_button_url} placeholder="Program detail CTA button URL" />
        </div>
      </div>
      <div>
        <h2 className="text-xl font-black text-emerald-950">Partner &amp; Sponsorship Page</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <input className="input" name="partner_kicker" defaultValue={settings.partner_kicker} placeholder="Partner page kicker" />
          <input className="input" name="partner_title" defaultValue={settings.partner_title} placeholder="Partner page heading" />
          <input className="input" name="partner_heading" defaultValue={settings.partner_heading} placeholder="Partner form heading" />
          <textarea className="input" name="partner_description" defaultValue={settings.partner_description} placeholder="Partner page description" rows={3} />
          <textarea className="input md:col-span-2" name="partner_intro" defaultValue={settings.partner_intro} placeholder="Partner section introduction" rows={3} />
        </div>
      </div>
      <div>
        <h2 className="text-xl font-black text-emerald-950">Footer Social Links</h2>
        <p className="mt-1 text-sm text-slate-600">Add a public profile URL to show its icon in the site footer. Leave a field blank to hide it.</p>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-sm font-bold">Facebook
            <input className="input" type="url" name="social_facebook" defaultValue={settings.social_facebook} placeholder="https://facebook.com/your-page" />
          </label>
          <label className="grid gap-1 text-sm font-bold">Instagram
            <input className="input" type="url" name="social_instagram" defaultValue={settings.social_instagram} placeholder="https://instagram.com/your-account" />
          </label>
          <label className="grid gap-1 text-sm font-bold">LinkedIn
            <input className="input" type="url" name="social_linkedin" defaultValue={settings.social_linkedin} placeholder="https://linkedin.com/company/your-page" />
          </label>
          <label className="grid gap-1 text-sm font-bold">YouTube
            <input className="input" type="url" name="social_youtube" defaultValue={settings.social_youtube} placeholder="https://youtube.com/@your-channel" />
          </label>
          <label className="grid gap-1 text-sm font-bold">X / Twitter
            <input className="input" type="url" name="social_twitter" defaultValue={settings.social_twitter} placeholder="https://x.com/your-account" />
          </label>
        </div>
      </div>
      <div>
        <h2 className="text-xl font-black text-emerald-950">Attendee Message Templates</h2>
        <p className="mt-1 text-sm text-slate-600">Use {`{name}`}, {`{program}`}, {`{ticket_code}`}, {`{date}`}, and {`{venue}`} where supported. Leave a field blank to use the default message.</p>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-sm font-bold">Registration email subject
            <input className="input" name="registration_email_subject" defaultValue={settings.registration_email_subject} maxLength={200} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Registration email heading
            <input className="input" name="registration_email_heading" defaultValue={settings.registration_email_heading} maxLength={200} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Registration email preview text
            <input className="input" name="registration_email_preheader" defaultValue={settings.registration_email_preheader} maxLength={500} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Registration SMS
            <textarea className="input" name="registration_sms_template" defaultValue={settings.registration_sms_template} rows={3} maxLength={500} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Registration email body
            <textarea className="input" name="registration_email_body" defaultValue={settings.registration_email_body} rows={4} maxLength={5000} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Waitlist email subject
            <input className="input" name="waitlist_email_subject" defaultValue={settings.waitlist_email_subject} maxLength={200} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Waitlist email heading
            <input className="input" name="waitlist_email_heading" defaultValue={settings.waitlist_email_heading} maxLength={200} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Waitlist email preview text
            <input className="input" name="waitlist_email_preheader" defaultValue={settings.waitlist_email_preheader} maxLength={500} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Waitlist email body
            <textarea className="input" name="waitlist_email_body" defaultValue={settings.waitlist_email_body} rows={4} maxLength={5000} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Pre-event reminder SMS (sent the day before)
            <textarea className="input" name="event_reminder_sms_template" defaultValue={settings.event_reminder_sms_template} rows={3} maxLength={500} />
          </label>
          <label className="grid gap-1 text-sm font-bold">Post-event follow-up SMS
            <textarea className="input" name="post_event_sms_template" defaultValue={settings.post_event_sms_template} rows={3} maxLength={500} />
          </label>
        </div>
      </div>
      <button className="btn btn-primary">Save Page Content</button>
    </form>
  );
}
