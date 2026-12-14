import type { FormQuestion } from '../types';

function displayLabel(id: string): string {
  if (id.startsWith('question_')) return 'Additional question';
  return id.replace(/[_-]+/g, ' ').replace(/\b\w/g, character => character.toUpperCase());
}

function displayValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join(', ');
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

export function SubmissionAnswers({
  value,
  questions
}: {
  value: unknown;
  questions: FormQuestion[];
}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;

  const answers = value as Record<string, unknown>;
  const questionOrder = new Map(questions.map((question, index) => [question.id, index]));
  const entries = Object.entries(answers)
    .map(([id, answer]) => ({
      id,
      label: questions.find(question => question.id === id)?.label || displayLabel(id),
      value: displayValue(answer),
      order: questionOrder.get(id) ?? Number.MAX_SAFE_INTEGER
    }))
    .filter(answer => answer.value)
    .sort((left, right) => left.order - right.order);

  if (!entries.length) return null;

  return (
    <dl className="admin-submission-answers" aria-label="Submitted details">
      {entries.map(answer => (
        <div className="admin-submission-answer" key={answer.id}>
          <dt>{answer.label}</dt>
          <dd>{answer.value}</dd>
        </div>
      ))}
    </dl>
  );
}
