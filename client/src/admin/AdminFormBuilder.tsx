import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { FormQuestion, FormQuestionType } from '../types';
import { api, errorMessage } from '../lib/api';

const questionTypes: Array<{ value: FormQuestionType; label: string }> = [
  { value: 'short_text', label: 'Short answer' },
  { value: 'paragraph', label: 'Paragraph' },
  { value: 'email', label: 'Email' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'single_choice', label: 'Multiple choice (one answer)' },
  { value: 'multiple_choice', label: 'Checkboxes (multiple answers)' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'checkbox', label: 'Yes / no (radio buttons)' }
];

const choiceQuestionTypes: FormQuestionType[] = ['single_choice', 'multiple_choice', 'dropdown'];
const otherQuestionTypes: FormQuestionType[] = ['single_choice', 'multiple_choice'];

type AdminFormKey = 'registration' | 'masterclass' | 'partner' | 'volunteer';

export function FormBuilderAdmin() {
  const [formKey, setFormKey] = useState<AdminFormKey>('registration');
  const [targetMode, setTargetMode] = useState<'one' | 'multiple'>('one');
  const [selectedFormKeys, setSelectedFormKeys] = useState<AdminFormKey[]>(['registration']);
  const [fields, setFields] = useState<FormQuestion[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [notice, setNotice] = useState<string>('');
  const [draggedFieldId, setDraggedFieldId] = useState<string | null>(null);
  const [dragOverFieldId, setDragOverFieldId] = useState<string | null>(null);

  const load = async (key: AdminFormKey) => {
    setLoading(true);
    setError('');
    setNotice('');
    try { setFields(await api<FormQuestion[]>(`/api/forms/${key}`)); }
    catch (err: unknown) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  };
  const activeFormKey = targetMode === 'one' ? formKey : selectedFormKeys[0];
  useEffect(() => {
    if (!activeFormKey) {
      setLoading(false);
      setFields([]);
      setError('Select at least one form to edit.');
      setNotice('');
      return;
    }
    void load(activeFormKey);
  }, [activeFormKey]);

  const updateField = (id: string, patch: Partial<FormQuestion>) => {
    setFields(current => current.map(field => field.id === id ? { ...field, ...patch } : field));
  };
  const reorderField = (sourceId: string, targetId: string) => {
    setFields(current => {
      const sourceIndex = current.findIndex(field => field.id === sourceId);
      const targetIndex = current.findIndex(field => field.id === targetId);
      if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return current;
      const next = [...current];
      const [moved] = next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };
  const moveField = (id: string, offset: -1 | 1) => {
    setFields(current => {
      const index = current.findIndex(field => field.id === id);
      const targetIndex = index + offset;
      if (index < 0 || targetIndex < 0 || targetIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
      return next;
    });
  };
  const optionIsDuplicate = (options: string[], optionIndex: number) => {
    const option = options[optionIndex]?.trim().toLowerCase();
    return Boolean(option) && options.some((value, index) =>
      index !== optionIndex && value.trim().toLowerCase() === option
    );
  };
  const save = async () => {
    const normalizedFields = fields.map(field => ({
      ...field,
      allow_other: otherQuestionTypes.includes(field.type) && field.allow_other === true,
      visible: field.visible !== false,
      options: choiceQuestionTypes.includes(field.type)
        ? field.options.map(option => option.trim()).filter(Boolean)
        : []
    }));
    const questionWithoutOptions = normalizedFields.find(field =>
      choiceQuestionTypes.includes(field.type) && field.options.length === 0
    );
    if (questionWithoutOptions) {
      setError(`Add at least one answer option for "${questionWithoutOptions.label}".`);
      setNotice('');
      return;
    }
    const questionWithDuplicateOptions = normalizedFields.find(field =>
      choiceQuestionTypes.includes(field.type) && field.options.some((_, index) => optionIsDuplicate(field.options, index))
    );
    if (questionWithDuplicateOptions) {
      setError(`Remove duplicate answer options from "${questionWithDuplicateOptions.label}".`);
      setNotice('');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const formKeys = targetMode === 'one' ? [formKey] : selectedFormKeys;
      if (!formKeys.length) {
        setError('Select at least one form to save.');
        return;
      }
      const saved = await api<Record<string, FormQuestion[]>>('/api/admin/forms', {
        method: 'PUT',
        body: JSON.stringify({
          form_keys: formKeys,
          fields: targetMode === 'multiple' ? normalizedFields.filter(field => !field.system) : normalizedFields
        })
      });
      setFields(saved[formKeys[0]]);
      const names: Record<AdminFormKey, string> = {
        registration: 'Program registration',
        masterclass: 'Masterclass application',
        partner: 'Partner / sponsorship inquiry',
        volunteer: 'Volunteer application'
      };
      setNotice(`Form questions saved for ${formKeys.map(key => names[key]).join(' and ')}.`);
    } catch (err: unknown) { setError(errorMessage(err)); }
    finally { setSaving(false); }
  };
  const addField = () => setFields(current => [...current, {
    id: `question_${crypto.randomUUID()}`,
    label: 'Untitled question',
    type: 'short_text',
    required: false,
    options: []
  }]);

  const toggleTarget = (key: AdminFormKey) => {
    setSelectedFormKeys(current => current.includes(key)
      ? current.filter(item => item !== key)
      : [...current, key]);
  };

  return (
    <section className="mt-5 grid gap-4">
      <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-black">Form Builder</h2>
          <p className="mt-1 text-sm text-slate-500">Choose what to ask and which answer format to use.</p>
          <p className="mt-1 text-xs text-slate-500">Built-in form questions can be edited here; essential contact and payment fields remain fixed.</p>
          {formKey === 'masterclass' && <p className="mt-2 text-xs text-slate-500">Masterclass application questions are separate from summit registration questions.</p>}
          {formKey === 'volunteer' && <p className="mt-2 text-xs text-slate-500">Volunteer contact and payment details stay fixed; existing application questions can be edited below.</p>}
        </div>
        <div className="grid gap-3 sm:min-w-72">
          <label className="grid gap-1 text-sm font-bold">Apply to
            <select className="input" value={targetMode} onChange={event => {
              const mode = event.target.value as 'one' | 'multiple';
              setTargetMode(mode);
              if (mode === 'multiple') setSelectedFormKeys([formKey]);
            }}>
              <option value="one">One form</option>
              <option value="multiple">Multiple forms</option>
            </select>
          </label>
          {targetMode === 'one' ? (
            <label className="grid gap-1 text-sm font-bold">Form
              <select className="input" value={formKey} onChange={event => setFormKey(event.target.value as AdminFormKey)}>
                <option value="registration">Program registration</option>
                <option value="masterclass">Masterclass application</option>
                <option value="partner">Partner / sponsorship inquiry</option>
                <option value="volunteer">Volunteer application</option>
              </select>
            </label>
          ) : (
            <div className="grid gap-2 rounded-xl border border-slate-200 p-3">
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={selectedFormKeys.includes('registration')} onChange={() => toggleTarget('registration')} />
                Program registration
              </label>
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={selectedFormKeys.includes('masterclass')} onChange={() => toggleTarget('masterclass')} />
                Masterclass application
              </label>
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={selectedFormKeys.includes('partner')} onChange={() => toggleTarget('partner')} />
                Partner / sponsorship inquiry
              </label>
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={selectedFormKeys.includes('volunteer')} onChange={() => toggleTarget('volunteer')} />
                Volunteer application
              </label>
            </div>
          )}
        </div>
      </div>
      {targetMode === 'multiple' && (
        <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
          Saving replaces custom questions in the selected forms. Built-in questions stay specific to each form and can be edited in single-form mode.
        </div>
      )}
      {error && <div className="rounded-lg bg-red-50 p-3 text-sm font-bold text-red-700">{error}</div>}
      {notice && <div className="rounded-lg bg-emerald-50 p-3 text-sm font-bold text-emerald-800">{notice}</div>}
      {loading ? <div className="card p-6 text-slate-500">Loading form questions...</div> : (
        <>
          {fields.map((field, index) => (
            <article
              key={field.id}
              className={`card admin-question-card grid gap-4 p-5 ${dragOverFieldId === field.id ? 'drag-target' : ''}`}
              onDragOver={event => {
                if (!draggedFieldId) return;
                event.preventDefault();
                setDragOverFieldId(field.id);
              }}
              onDrop={event => {
                event.preventDefault();
                const sourceId = event.dataTransfer.getData('text/plain') || draggedFieldId;
                if (sourceId) reorderField(sourceId, field.id);
                setDraggedFieldId(null);
                setDragOverFieldId(null);
              }}
            >
              <div className="admin-question-topline flex items-start gap-3">
                <button
                  type="button"
                  className="admin-question-drag"
                  draggable={!field.system}
                  aria-label={`Drag to reorder question ${index + 1}`}
                  title={field.system ? 'Built-in question' : 'Drag to reorder'}
                  onDragStart={event => {
                    setDraggedFieldId(field.id);
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/plain', field.id);
                  }}
                  onDragEnd={() => {
                    setDraggedFieldId(null);
                    setDragOverFieldId(null);
                  }}
                >
                  <span aria-hidden="true">⋮⋮</span>
                </button>
                <span className="mt-3 text-sm font-bold text-slate-400">{index + 1}.</span>
                <div className="admin-question-fields grid min-w-0 flex-1 gap-3 md:grid-cols-2">
                  <input className="input" value={field.label} maxLength={160} aria-label="Question label" onChange={event => updateField(field.id, { label: event.target.value })} />
                  <select className="input" value={field.type} aria-label="Answer type" disabled={field.system} onChange={event => {
                    const type = event.target.value as FormQuestionType;
                    setFields(current => current.map(item => {
                      if (item.id !== field.id) return item;
                      const options = choiceQuestionTypes.includes(type)
                        ? (choiceQuestionTypes.includes(item.type) && item.options.length ? item.options : ['', ''])
                        : [];
                      return {
                        ...item,
                        type,
                        options,
                        allow_other: otherQuestionTypes.includes(type)
                          && otherQuestionTypes.includes(item.type)
                          && item.allow_other === true
                      };
                    }));
                  }}>
                    {questionTypes.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}
                  </select>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button type="button" className="admin-question-move" disabled={field.system || index === 0} onClick={() => moveField(field.id, -1)} aria-label={`Move question ${index + 1} up`}>Move up</button>
                  <button type="button" className="admin-question-move" disabled={field.system || index === fields.length - 1} onClick={() => moveField(field.id, 1)} aria-label={`Move question ${index + 1} down`}>Move down</button>
                  <button type="button" className="btn btn-outline py-2 text-red-700" disabled={field.system} title={field.system ? 'Built-in questions cannot be removed' : undefined} aria-label={`Remove question ${index + 1}`} onClick={() => setFields(current => current.filter(item => item.id !== field.id))}><X size={16}/></button>
                </div>
              </div>
              {field.system && <p className="pl-7 text-xs text-slate-500">Built-in question: its label, required status, and options are editable; its type and data mapping are fixed.</p>}
              {choiceQuestionTypes.includes(field.type) && (
                <div className="grid gap-2 pl-7">
                  <p className="text-sm font-bold">Answer options</p>
                  {field.options.map((option, optionIndex) => {
                    const duplicate = optionIsDuplicate(field.options, optionIndex);
                    const duplicateMessageId = `${field.id}-option-${optionIndex}-duplicate`;
                    return (
                    <div key={`${field.id}-option-${optionIndex}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                      <label className="sr-only" htmlFor={`${field.id}-option-${optionIndex}`}>Option {optionIndex + 1}</label>
                      <input
                        id={`${field.id}-option-${optionIndex}`}
                        className="input"
                        value={option}
                        maxLength={120}
                        placeholder={`Option ${optionIndex + 1}`}
                        aria-invalid={duplicate || undefined}
                        aria-describedby={duplicate ? duplicateMessageId : undefined}
                        onChange={event => {
                          const value = event.target.value;
                          setFields(current => current.map(item => item.id === field.id
                            ? { ...item, options: item.options.map((optionValue, index) => index === optionIndex ? value : optionValue) }
                            : item));
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-outline shrink-0 px-3 py-2 text-red-700"
                        aria-label={`Remove option ${optionIndex + 1}`}
                        onClick={() => setFields(current => current.map(item => item.id === field.id
                          ? { ...item, options: item.options.filter((_, index) => index !== optionIndex) }
                          : item))}
                      >
                        <X size={16} />
                      </button>
                      {duplicate && <span id={duplicateMessageId} className="admin-option-error col-span-2" role="status">Duplicate answer option.</span>}
                    </div>
                    );
                  })}
                  <button
                    type="button"
                    className="btn btn-outline justify-self-start py-2"
                    onClick={() => setFields(current => current.map(item => item.id === field.id
                      ? { ...item, options: [...item.options, ''] }
                      : item))}
                  >
                    Add option
                  </button>
                </div>
              )}
              {otherQuestionTypes.includes(field.type) && (
                <label className="flex items-center gap-2 pl-7 text-sm font-bold">
                  <input
                    type="checkbox"
                    checked={field.allow_other === true}
                    onChange={event => updateField(field.id, { allow_other: event.target.checked })}
                  />
                  Include an “Other” option with a text field
                </label>
              )}
              <div className="flex flex-wrap gap-x-5 gap-y-2 pl-7">
                <label className="flex items-center gap-2 text-sm font-bold">
                  <input
                    type="checkbox"
                    checked={field.required}
                    onChange={event => updateField(field.id, {
                      required: event.target.checked,
                      ...(event.target.checked ? { visible: true } : {})
                    })}
                  />
                  Required
                </label>
                {field.system && !field.required && (
                  <label className="flex items-center gap-2 text-sm font-bold">
                    <input
                      type="checkbox"
                      checked={field.visible !== false}
                      onChange={event => updateField(field.id, { visible: event.target.checked })}
                    />
                    Show this question
                  </label>
                )}
              </div>
            </article>
          ))}
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-outline" onClick={addField}>Add question</button>
            <button type="button" className="btn btn-primary" disabled={saving || (targetMode === 'multiple' && selectedFormKeys.length === 0)} onClick={() => void save()}>
              {saving ? 'Saving...' : targetMode === 'multiple' ? `Save to ${selectedFormKeys.length} form${selectedFormKeys.length === 1 ? '' : 's'}` : 'Save form questions'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
