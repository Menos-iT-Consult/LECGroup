import type { RefObject } from 'react';

const messageVariables = ['{name}', '{ticket_code}', '{program}', '{date}', '{venue}', '{city}'];

type MessageInputRef = RefObject<HTMLInputElement | HTMLTextAreaElement | null>;

export function MessageVariableButtons({
  inputRef,
  onChange
}: {
  inputRef: MessageInputRef;
  onChange: (value: string) => void;
}) {
  const insert = (variable: string) => {
    const input = inputRef.current;
    if (!input) return;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    onChange(`${input.value.slice(0, start)}${variable}${input.value.slice(end)}`);
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(start + variable.length, start + variable.length);
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="font-bold text-slate-500">Insert:</span>
      {messageVariables.map(variable => (
        <button
          key={variable}
          type="button"
          className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono font-bold text-emerald-800 hover:bg-emerald-100"
          onClick={() => insert(variable)}
          aria-label={`Insert ${variable}`}
        >
          {variable}
        </button>
      ))}
    </div>
  );
}
