import React, { useState } from 'react';
import type { FormQuestion } from '../types';

export function CustomQuestionFields({ fields }: { fields: FormQuestion[] }) {
  const [multipleChoiceAnswers, setMultipleChoiceAnswers] = useState<Record<string, string[]>>({});

  const updateMultipleChoice = (fieldId: string, option: string, checked: boolean, checkbox: HTMLInputElement) => {
    checkbox.closest('.grid')?.querySelector<HTMLInputElement>('input[data-multiple-choice-required]')
      ?.setCustomValidity('');
    setMultipleChoiceAnswers(current => {
      const selected = current[fieldId] || [];
      return {
        ...current,
        [fieldId]: checked
          ? [...selected.filter(value => value !== option), option]
          : selected.filter(value => value !== option)
      };
    });
  };

  return <>{fields.map(field => {
    const name = `custom_${field.id}`;
    const required = field.required && field.type !== 'multiple_choice';
    const inputClass = 'input';
    let control: React.ReactNode;
    switch (field.type) {
      case 'paragraph':
        control = <textarea className={inputClass} name={name} rows={3} required={required} />;
        break;
      case 'single_choice':
        control = <div className="grid gap-2">{field.options.map(option => <label key={option} className="form-choice-control flex items-center gap-2 text-sm"><input type="radio" name={name} value={option} required={required} />{option}</label>)}</div>;
        break;
      case 'multiple_choice':
        control = (
          <div className="grid gap-2">
            {field.options.map(option => (
              <label key={option} className="form-choice-control flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name={name}
                  value={option}
                  checked={(multipleChoiceAnswers[field.id] || []).includes(option)}
                  onChange={event => updateMultipleChoice(field.id, option, event.target.checked, event.target)}
                />
                {option}
              </label>
            ))}
            <input
              className="sr-only"
              type="text"
              tabIndex={-1}
              aria-hidden="true"
              data-multiple-choice-required
              required={field.required}
              value={(multipleChoiceAnswers[field.id] || []).join(',')}
              onChange={() => {}}
              onInvalid={event => event.currentTarget.setCustomValidity('Select at least one option.')}
            />
          </div>
        );
        break;
      case 'dropdown':
        control = <select className={inputClass} name={name} required={required}><option value="">Select an option</option>{field.options.map(option => <option key={option} value={option}>{option}</option>)}</select>;
        break;
      case 'checkbox':
        control = <label className="form-choice-control flex items-center gap-2 text-sm"><input type="checkbox" name={name} value="true" required={required} />Yes</label>;
        break;
      default:
        control = <input className={inputClass} name={name} type={field.type === 'short_text' ? 'text' : field.type} required={required} />;
    }
    return <div key={field.id} className="grid gap-2 text-sm font-bold"><span>{field.label}{field.required && <span className="text-red-600"> *</span>}</span>{control}</div>;
  })}</>;
}

export function collectCustomAnswers(form: FormData, fields: FormQuestion[]): Record<string, unknown> {
  return Object.fromEntries(fields.map(field => {
    const name = `custom_${field.id}`;
    if (field.type === 'checkbox') return [field.id, form.has(name)];
    if (field.type === 'multiple_choice') return [field.id, form.getAll(name).map(String)];
    return [field.id, String(form.get(name) ?? '')];
  }));
}
