import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../lib/api';
import type { CareerOpportunity } from '../types';

function opportunityPayload(form: FormData) {
  return {
    opportunity_type: form.get('opportunity_type'),
    title: String(form.get('title') || ''),
    department: String(form.get('department') || ''),
    location: String(form.get('location') || ''),
    work_arrangement: String(form.get('work_arrangement') || ''),
    summary: String(form.get('summary') || ''),
    description: String(form.get('description') || ''),
    requirements: String(form.get('requirements') || ''),
    application_url: String(form.get('application_url') || ''),
    deadline: String(form.get('deadline') || '') || null,
    status: form.get('status'),
    published: form.has('published'),
    sort_order: Number(form.get('sort_order') || 0)
  };
}

export function AdminCareers() {
  const [opportunities, setOpportunities] = useState<CareerOpportunity[]>([]);
  const [editing, setEditing] = useState<CareerOpportunity | null>(null);
  const [formVersion, setFormVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = () => {
    setLoading(true);
    api<CareerOpportunity[]>('/api/admin/careers')
      .then(setOpportunities)
      .catch(loadError => setError(errorMessage(loadError)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    refresh();
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api<CareerOpportunity>(
        editing ? `/api/admin/careers/${editing.id}` : '/api/admin/careers',
        { method: editing ? 'PUT' : 'POST', body: JSON.stringify(opportunityPayload(form)) }
      );
      setEditing(null);
      setFormVersion(current => current + 1);
      setNotice(editing ? 'Career opportunity updated.' : 'Career opportunity added.');
      refresh();
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (opportunity: CareerOpportunity) => {
    if (!window.confirm(`Delete "${opportunity.title}"? This cannot be undone.`)) return;
    setError('');
    setNotice('');
    try {
      await api(`/api/admin/careers/${opportunity.id}`, { method: 'DELETE' });
      if (editing?.id === opportunity.id) setEditing(null);
      setNotice('Career opportunity deleted.');
      refresh();
    } catch (deleteError: unknown) {
      setError(errorMessage(deleteError));
    }
  };

  return (
    <div className="mt-5 grid gap-5">
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
      {notice && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{notice}</p>}
      <form key={`${editing?.id || 'new'}-${formVersion}`} onSubmit={submit} className="card grid gap-4 p-5 md:grid-cols-2">
        <div className="md:col-span-2">
          <h2 className="text-xl font-black text-emerald-950">{editing ? 'Edit opportunity' : 'Add an opportunity'}</h2>
          <p className="mt-1 text-sm text-slate-600">Create job or internship listings, choose when they appear, and add an application link or email.</p>
        </div>
        <label className="grid gap-1 text-sm font-bold">
          Opportunity type
          <select className="input" name="opportunity_type" defaultValue={editing?.opportunity_type || 'JOB'}>
            <option value="JOB">Job</option>
            <option value="INTERNSHIP">Internship</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Listing title
          <input className="input" name="title" defaultValue={editing?.title || ''} maxLength={200} required />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Team / department
          <input className="input" name="department" defaultValue={editing?.department || ''} maxLength={160} />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Location
          <input className="input" name="location" defaultValue={editing?.location || ''} maxLength={200} placeholder="e.g. Accra, Ghana" />
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Work arrangement
          <select className="input" name="work_arrangement" defaultValue={editing?.work_arrangement || ''}>
            <option value="">Not specified</option>
            <option>On-site</option>
            <option>Hybrid</option>
            <option>Remote</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Application deadline
          <input className="input" name="deadline" type="date" defaultValue={editing?.deadline?.slice(0, 10) || ''} />
        </label>
        <label className="grid gap-1 text-sm font-bold md:col-span-2">
          Short summary
          <textarea className="input" name="summary" rows={2} maxLength={600} defaultValue={editing?.summary || ''} />
        </label>
        <label className="grid gap-1 text-sm font-bold md:col-span-2">
          Role description
          <textarea className="input" name="description" rows={5} maxLength={10000} defaultValue={editing?.description || ''} required />
        </label>
        <label className="grid gap-1 text-sm font-bold md:col-span-2">
          Requirements (one per line)
          <textarea className="input" name="requirements" rows={4} maxLength={10000} defaultValue={editing?.requirements || ''} />
        </label>
        <label className="grid gap-1 text-sm font-bold md:col-span-2">
          Application link or email
          <input className="input" name="application_url" type="text" maxLength={2048} defaultValue={editing?.application_url || ''} placeholder="https://... or mailto:careers@example.com" />
          <span className="font-normal text-slate-500">Applicants will open this link. Leave blank to publish without an application button.</span>
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Listing status
          <select className="input" name="status" defaultValue={editing?.status || 'OPEN'}>
            <option value="OPEN">Open</option>
            <option value="CLOSED">Closed</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Display order
          <input className="input" name="sort_order" type="number" min="0" step="1" defaultValue={editing?.sort_order ?? 0} />
        </label>
        <label className="flex items-center gap-2 text-sm font-bold md:col-span-2">
          <input type="checkbox" name="published" defaultChecked={editing?.published !== false} />
          Visible on the careers page
        </label>
        <div className="flex flex-wrap gap-2 md:col-span-2">
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving...' : editing ? 'Save changes' : 'Add opportunity'}</button>
          {editing && <button type="button" className="btn btn-outline" disabled={busy} onClick={() => setEditing(null)}>Cancel edit</button>}
        </div>
      </form>

      <section className="grid gap-3" aria-label="Career listings">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-black text-emerald-950">Career listings</h2>
          <span className="text-sm text-slate-500">{opportunities.length} total</span>
        </div>
        {loading && <p className="card p-5 text-sm text-slate-500" role="status">Loading career listings...</p>}
        {!loading && opportunities.length === 0 && <p className="card p-5 text-sm text-slate-500">No career listings have been added.</p>}
        {opportunities.map(opportunity => (
          <article key={opportunity.id} className="card flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-emerald-950">{opportunity.title}</h3>
                <span className="badge bg-emerald-100 text-emerald-800">{opportunity.opportunity_type === 'INTERNSHIP' ? 'Internship' : 'Job'}</span>
                <span className={`badge ${opportunity.status === 'OPEN' && opportunity.published ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                  {opportunity.status === 'CLOSED' ? 'Closed' : opportunity.published ? 'Published' : 'Hidden'}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500">{[opportunity.department, opportunity.location].filter(Boolean).join(' · ') || 'No department or location specified'}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn btn-outline py-2" onClick={() => setEditing(opportunity)}>Edit</button>
              <button type="button" className="btn btn-outline py-2 text-red-700" onClick={() => void remove(opportunity)}>Delete</button>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
