import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ImagePicker } from '../components/ImagePicker';
import { api, errorMessage } from '../lib/api';
import type { Program } from '../types';
import { AdminGallery } from './AdminGallery';

type AdminContentType = 'speakers'|'testimonials'|'itinerary_items'|'impact_stats'|'media_items'|'program_agenda'|'faqs'|'sponsors';

const contentEditFields: Record<AdminContentType, Array<{ name: string; label: string; multiline?: boolean }>> = {
  speakers: [{ name: 'name', label: 'Name' }, { name: 'role', label: 'Role' }, { name: 'organization', label: 'Organization' }, { name: 'photo_url', label: 'Photo' }, { name: 'bio', label: 'Biography', multiline: true }],
  testimonials: [{ name: 'person_name', label: 'Person name' }, { name: 'person_role', label: 'Role' }, { name: 'photo_url', label: 'Photo' }, { name: 'quote', label: 'Quote', multiline: true }],
  itinerary_items: [{ name: 'date_label', label: 'Date / location' }, { name: 'time_label', label: 'Time' }, { name: 'title', label: 'Title' }, { name: 'venue', label: 'Venue' }],
  impact_stats: [{ name: 'value', label: 'Value' }, { name: 'label', label: 'Label' }],
  media_items: [{ name: 'title', label: 'Title' }, { name: 'image_url', label: 'Image' }, { name: 'category', label: 'Album' }, { name: 'caption', label: 'Caption', multiline: true }],
  program_agenda: [{ name: 'program_id', label: 'Program' }, { name: 'time_label', label: 'Time' }, { name: 'title', label: 'Title' }, { name: 'speaker_name', label: 'Speaker' }, { name: 'description', label: 'Description', multiline: true }],
  faqs: [{ name: 'question', label: 'Question', multiline: true }, { name: 'answer', label: 'Answer', multiline: true }],
  sponsors: [{ name: 'name', label: 'Sponsor name' }, { name: 'logo_url', label: 'Logo' }, { name: 'website_url', label: 'Website URL' }, { name: 'tier', label: 'Sponsor tier' }]
};

const imageFieldNames = new Set(['photo_url','image_url','logo_url','banner_url','og_image']);

export function ContentAdmin({ programs }: { programs: Program[] }) {
  const [type, setType] = useState<AdminContentType>('speakers');
  const [formVersion, setFormVersion] = useState(0);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string>('');
  const [albumFilter, setAlbumFilter] = useState('all');
  const refresh = () => api<Array<Record<string, unknown>>>(`/api/admin/content/${type}`)
    .then(items => {
      setRows(items);
      setError('');
    })
    .catch(loadError => {
      console.error(loadError);
      setError(errorMessage(loadError));
    });
  useEffect(() => {
    setEditing(null);
    setError('');
    setAlbumFilter('all');
    void refresh();
  }, [type]);
  const albumNames = Array.from(new Set(rows.map(row => String(row.category || '').trim() || 'Event Photos')));
  const visibleRows = type === 'media_items' && albumFilter !== 'all'
    ? rows.filter(row => (String(row.category || '').trim() || 'Event Photos') === albumFilter)
    : rows;
  const nextSortOrder = Math.max(0, ...rows.map(row => Number(row.sort_order) || 0)) + 1;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {
      ...Object.fromEntries(Array.from(form.entries()).map(([key,value]) => [key,String(value)])),
      published: form.has('published'),
      sort_order: Number(form.get('sort_order') || 0)
    };
    setError('');
    try {
      await api(`/api/admin/content/${type}`,{method:'POST',body:JSON.stringify(body)});
      setFormVersion(current => current + 1);
      refresh();
    } catch (error: unknown) { setError(errorMessage(error)); }
  };
  const saveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {
      ...Object.fromEntries(Array.from(form.entries()).map(([key,value]) => [key,String(value)])),
      published: form.has('published'),
      sort_order: Number(form.get('sort_order') || 0)
    };
    setError('');
    try {
      await api(`/api/admin/content/${type}/${String(editing.id)}`,{method:'PUT',body:JSON.stringify(body)});
      setEditing(null);
      refresh();
    } catch (error: unknown) { setError(errorMessage(error)); }
  };
  const remove = async (id: unknown) => {
    setError('');
    try {
      await api(`/api/admin/content/${type}/${String(id)}`,{method:'DELETE'});
      refresh();
    } catch (error: unknown) { setError(errorMessage(error)); }
  };
  return (
    <div className="mt-5 grid gap-5">
      <div className="flex flex-wrap gap-2">{([['speakers','Speakers'],['program_agenda','Program Agendas'],['testimonials','Testimonials'],['itinerary_items','Itinerary'],['impact_stats','Impact Stats'],['media_items','Gallery'],['faqs','FAQs'],['sponsors','Sponsors']] as const).map(([value,label]) => <button key={value} onClick={() => setType(value)} className={`rounded-full px-4 py-2 text-sm font-bold ${type===value?'emerald text-white':'border bg-white'}`}>{label}</button>)}</div>
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</div>}
      {type === 'media_items' ? (
        <AdminGallery albums={albumNames} nextSortOrder={nextSortOrder} onUploaded={refresh} />
      ) : <form key={`${type}-${formVersion}`} onSubmit={submit} className="card grid gap-3 p-5 md:grid-cols-2">
        {type==='speakers' && <><input className="input" name="name" placeholder="Speaker name" required /><input className="input" name="role" placeholder="Role" /><input className="input" name="organization" placeholder="Organization" /><div className="md:col-span-2"><ImagePicker name="photo_url" label="Speaker photo" /></div><textarea className="input md:col-span-2" name="bio" placeholder="Biography" /></>}
        {type==='testimonials' && <><input className="input" name="person_name" placeholder="Person name" required /><input className="input" name="person_role" placeholder="Role" /><div className="md:col-span-2"><ImagePicker name="photo_url" label="Testimonial photo" /></div><textarea className="input md:col-span-2" name="quote" placeholder="Testimonial quote" required /></>}
        {type==='itinerary_items' && <><input className="input" name="date_label" placeholder="Date / location" required /><input className="input" name="time_label" placeholder="Time" /><input className="input" name="title" placeholder="Event title" required /><input className="input" name="venue" placeholder="Venue" /></>}
        {type==='impact_stats' && <><input className="input" name="value" placeholder="Value, e.g. 88%" required /><input className="input" name="label" placeholder="Label" required /></>}
        {type==='program_agenda' && <><select className="input" name="program_id" required defaultValue=""><option value="" disabled>Select a program</option>{programs.map(program => <option key={program.id} value={program.id}>{program.title}</option>)}</select><input className="input" name="time_label" placeholder="Time" /><input className="input" name="title" placeholder="Agenda item" required /><input className="input" name="speaker_name" placeholder="Speaker" /><textarea className="input md:col-span-2" name="description" placeholder="Agenda description" /></>}
        {type==='faqs' && <><input className="input md:col-span-2" name="question" placeholder="Question" required /><textarea className="input md:col-span-2" name="answer" placeholder="Answer" rows={3} required /></>}
        {type==='sponsors' && <><input className="input" name="name" placeholder="Sponsor name" required /><div className="md:col-span-2"><ImagePicker name="logo_url" label="Sponsor logo" required /></div><input className="input" name="website_url" placeholder="Website URL (optional)" /><input className="input" name="tier" placeholder="Sponsor tier (optional)" /></>}
        <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" name="published" defaultChecked />Visible on public site</label>
        <label className="grid gap-1 text-sm font-bold">Display order<input className="input" type="number" name="sort_order" min="0" defaultValue="0" /></label>
        <button className="btn btn-primary md:col-span-2">Add Content</button>
      </form>}
      {type === 'media_items' && (
        <label className="grid max-w-sm gap-1 text-sm font-bold">
          Filter by album
          <select className="input" value={albumFilter} onChange={event => setAlbumFilter(event.target.value)}>
            <option value="all">All albums</option>
            {albumNames.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      )}
      <div className="card divide-y">{visibleRows.map(row => <div key={String(row.id)} className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><b>{String(row.name || row.question || row.person_name || row.title || row.label || row.value || row.date_label)}</b><div className="mt-1 text-xs text-slate-500">{row.published === false ? 'Hidden' : 'Published'}{type === 'media_items' ? ` · Album ${String(row.category || 'Event Photos')}` : ''} · Order {Number(row.sort_order || 0)}</div></div>
          <div className="flex gap-2">
            <button type="button" className="btn btn-outline px-3 py-2" onClick={() => setEditing(editing?.id === row.id ? null : { ...row })}>{editing?.id === row.id ? 'Close' : 'Edit'}</button>
            <button type="button" onClick={() => void remove(row.id)} className="btn btn-outline px-3 py-2 text-red-700">Delete</button>
          </div>
        </div>
        {editing && editing.id === row.id && (
          <form onSubmit={saveEdit} className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 md:grid-cols-2">
            {contentEditFields[type].map(field => field.name === 'program_id'
              ? <label key={field.name} className="grid gap-1 text-sm font-bold">{field.label}<select className="input" name={field.name} defaultValue={String(editing[field.name] || '')} required><option value="" disabled>Select program</option>{programs.map(program => <option key={program.id} value={program.id}>{program.title}</option>)}</select></label>
              : imageFieldNames.has(field.name)
              ? <div key={field.name} className="grid gap-1 text-sm font-bold">{field.label}<ImagePicker name={field.name} label={field.label} defaultValue={String(editing[field.name] || '')} required={['image_url','logo_url'].includes(field.name)} /></div>
              : <label key={field.name} className="grid gap-1 text-sm font-bold">{field.label}{field.multiline
                ? <textarea className="input" name={field.name} defaultValue={String(editing[field.name] || '')} rows={3} />
                : <input className="input" name={field.name} defaultValue={String(editing[field.name] || '')} />}
              </label>)}
            <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" name="published" defaultChecked={editing.published !== false} />Visible on public site</label>
            <label className="grid gap-1 text-sm font-bold">Display order<input className="input" name="sort_order" type="number" min="0" defaultValue={Number(editing.sort_order || 0)} /></label>
            <button className="btn btn-primary md:col-span-2">Save changes</button>
          </form>
        )}
      </div>)}
      {!visibleRows.length && <p className="p-4 text-sm text-slate-500">{type === 'media_items' && albumFilter !== 'all' ? 'No photos are in this album.' : 'No content has been added.'}</p>}</div>
      {type === 'speakers' && <ProgramSpeakerAdmin programs={programs} speakers={rows} />}
    </div>
  );
}

function ProgramSpeakerAdmin({ programs, speakers }: { programs: Program[]; speakers: Array<Record<string, unknown>> }) {
  const [links, setLinks] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState<string>('');
  const refresh = () => api<Array<Record<string, unknown>>>('/api/admin/program-speakers').then(setLinks).catch(err => setError(errorMessage(err)));
  useEffect(() => { void refresh(); }, []);

  const assign = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const target = event.currentTarget;
    const form = new FormData(target);
    try {
      await api('/api/admin/program-speakers', {
        method: 'POST',
        body: JSON.stringify({
          program_id: String(form.get('program_id') || ''),
          speaker_id: String(form.get('speaker_id') || ''),
          topic: String(form.get('topic') || '')
        })
      });
      target.reset();
      refresh();
    } catch (err: unknown) { setError(errorMessage(err)); }
  };
  const remove = async (row: Record<string, unknown>) => {
    setError('');
    try {
      await api(`/api/admin/program-speakers/${String(row.program_id)}/${String(row.speaker_id)}`, { method: 'DELETE' });
      refresh();
    } catch (err: unknown) { setError(errorMessage(err)); }
  };

  return (
    <section className="card grid gap-4 p-5">
      <div><h3 className="text-lg font-black">Assign speakers to programs</h3><p className="mt-1 text-sm text-slate-500">Program details show assigned speakers and topics.</p></div>
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <form onSubmit={assign} className="grid gap-3 md:grid-cols-4">
        <select className="input" name="program_id" required defaultValue=""><option value="" disabled>Select program</option>{programs.map(program => <option key={program.id} value={program.id}>{program.title}</option>)}</select>
        <select className="input" name="speaker_id" required defaultValue=""><option value="" disabled>Select speaker</option>{speakers.map(speaker => <option key={String(speaker.id)} value={String(speaker.id)}>{String(speaker.name)}</option>)}</select>
        <input className="input" name="topic" placeholder="Talk / topic (optional)" />
        <button className="btn btn-primary" disabled={!programs.length || !speakers.length}>Assign Speaker</button>
      </form>
      <div className="divide-y">
        {links.map(link => <div key={`${String(link.program_id)}:${String(link.speaker_id)}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div><b>{String(link.speaker_name)}</b><div className="text-sm text-slate-500">{String(link.program_title)}{link.topic ? ` · ${String(link.topic)}` : ''}</div></div>
          <button type="button" className="btn btn-outline px-3 py-2 text-red-700" onClick={() => void remove(link)}>Unassign</button>
        </div>)}
      </div>
    </section>
  );
}
