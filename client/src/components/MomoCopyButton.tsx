import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Copy, X } from 'lucide-react';

export function MomoCopyButton({ number, className = '' }: { number: string; className?: string }) {
  const [toast, setToast] = useState<'copied' | 'failed' | null>(null);
  const timeout = useRef<number | null>(null);

  useEffect(() => () => {
    if (timeout.current !== null) window.clearTimeout(timeout.current);
  }, []);

  const notify = (state: 'copied' | 'failed') => {
    if (timeout.current !== null) window.clearTimeout(timeout.current);
    setToast(state);
    timeout.current = window.setTimeout(() => setToast(null), 2500);
  };

  const copy = async () => {
    if (!navigator.clipboard?.writeText) {
      console.error('Clipboard access is unavailable in this browser context.');
      notify('failed');
      return;
    }
    try {
      await navigator.clipboard.writeText(number);
      notify('copied');
    } catch (error: unknown) {
      console.error('Unable to copy the MoMo number.', error);
      notify('failed');
    }
  };

  return (
    <>
      <button type="button" onClick={() => void copy()} className={`btn btn-outline ${className}`}>
        <Copy size={15} /> Copy number
      </button>
      {toast && (
        <div
          className={`fixed bottom-5 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold shadow-xl ${toast === 'copied' ? 'bg-emerald-800 text-white' : 'bg-red-700 text-white'}`}
          role={toast === 'copied' ? 'status' : 'alert'}
          aria-live={toast === 'copied' ? 'polite' : 'assertive'}
        >
          {toast === 'copied' ? <CheckCircle2 size={17} /> : <X size={17} />}
          {toast === 'copied' ? 'MoMo number copied' : 'Could not copy the number. Please copy it manually.'}
        </div>
      )}
    </>
  );
}
