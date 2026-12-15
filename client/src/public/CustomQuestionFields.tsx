import React, { useState } from 'react';
import type { FormQuestion } from '../types';

const otherOptionValue = (fieldId: string) => `__LECGROUP_OTHER_OPTION__:${fieldId}`;
const otherAnswerName = (fieldId: string) => `custom_other_${fieldId}`;

export function CustomQuestionFields({ fields }: { fields: FormQuestion[] }) {
  const [multipleChoiceAnswers, setMultipleChoiceAnswers] = useState<Record<string, string[]>>({});
  const [otherSelections, setOtherSelections] = useState<Record<string, boolean>>({});
  const [otherAnswers, setOtherAnswers] = useState<Record<string, string>>({});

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

  return <>{fields.filter(field => field.visible !== false).map((field, index) => {
    const name = `custom_${field.id}`;
    const labelId = `custom-question-${field.id}`;
    const required = field.required && field.type !== 'multiple_choice';
    const inputClass = 'input';
    let control: React.ReactNode;
    switch (field.type) {
      case 'paragraph':
        control = <textarea className={inputClass} name={name} rows={3} required={required} aria-labelledby={labelId} />;
        break;
      case 'single_choice':
        control = (
          <div className="grid gap-2">
            {field.options.map(option => (
              <label key={option} className="form-choice-control flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name={name}
                  value={option}
                  required={required}
                  onChange={() => setOtherSelections(current => ({ ...current, [field.id]: false }))}
                />
                {option}
              </label>
            ))}
            {field.allow_other && (
              <>
                <label className="form-choice-control flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name={name}
                    value={otherOptionValue(field.id)}
                    required={required}
                    checked={otherSelections[field.id] === true}
                    onChange={() => setOtherSelections(current => ({ ...current, [field.id]: true }))}
                  />
                  Other
                </label>
                {otherSelections[field.id] && (
                  <input
                    className={inputClass}
                    name={otherAnswerName(field.id)}
                    aria-label={`${field.label}: other option`}
                    placeholder="Enter your answer"
                    maxLength={5000}
                    required
                    value={otherAnswers[field.id] || ''}
                    onChange={event => setOtherAnswers(current => ({ ...current, [field.id]: event.target.value }))}
                  />
                )}
              </>
            )}
          </div>
        );
        break;
      case 'multiple_choice':
        {
          const otherOption = otherOptionValue(field.id);
          const otherSelected = (multipleChoiceAnswers[field.id] || []).includes(otherOption);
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
            {field.allow_other && (
              <>
                <label className="form-choice-control flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name={name}
                    value={otherOption}
                    checked={otherSelected}
                    onChange={event => updateMultipleChoice(field.id, otherOption, event.target.checked, event.target)}
                  />
                  Other
                </label>
                {otherSelected && (
                  <input
                    className={inputClass}
                    name={otherAnswerName(field.id)}
                    aria-label={`${field.label}: other option`}
                    placeholder="Enter your answer"
                    maxLength={5000}
                    required
                    value={otherAnswers[field.id] || ''}
                    onChange={event => setOtherAnswers(current => ({ ...current, [field.id]: event.target.value }))}
                  />
                )}
              </>
            )}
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
        }
        break;
      case 'dropdown':
        control = <select className={inputClass} name={name} required={required} aria-labelledby={labelId}><option value="">Select an option</option>{field.options.map(option => <option key={option} value={option}>{option}</option>)}</select>;
        break;
      case 'checkbox':
        control = (
          <div className="grid gap-2">
            <label className="form-choice-control flex items-center gap-2 text-sm">
              <input type="radio" name={name} value="true" required={required} />
              Yes
            </label>
            <label className="form-choice-control flex items-center gap-2 text-sm">
              <input type="radio" name={name} value="false" required={required} />
              No
            </label>
          </div>
        );
        break;
      default:
        control = <input className={inputClass} name={name} type={field.type === 'short_text' ? 'text' : field.type} required={required} aria-labelledby={labelId} />;
    }
    return (
      <fieldset key={field.id} className="custom-question-field">
        <legend className="custom-question-legend">
          <span className="custom-question-number" aria-hidden="true">{index + 1}</span>
          <span id={labelId} className="custom-question-title">
            {field.label}{field.required && <span className="custom-question-required"> *</span>}
          </span>
        </legend>
        <div className="custom-question-control">{control}</div>
      </fieldset>
    );
  })}</>;
}

export function collectCustomAnswers(form: FormData, fields: FormQuestion[]): Record<string, unknown> {
  return Object.fromEntries(fields.filter(field => field.visible !== false).map(field => {
    const name = `custom_${field.id}`;
    if (field.type === 'checkbox') {
      const answer = form.get(name);
      return [field.id, answer === null ? (field.required ? null : false) : answer === 'true'];
    }
    if (field.type === 'multiple_choice') {
      const selected = form.getAll(name).map(String);
      const otherValue = otherOptionValue(field.id);
      return [field.id, field.allow_other && selected.includes(otherValue)
        ? [...selected.filter(value => value !== otherValue), String(form.get(otherAnswerName(field.id)) ?? '').trim()]
        : selected];
    }
    const selected = String(form.get(name) ?? '');
    return [field.id, field.type === 'single_choice' && field.allow_other && selected === otherOptionValue(field.id)
      ? String(form.get(otherAnswerName(field.id)) ?? '').trim()
      : selected];
  }));
}
