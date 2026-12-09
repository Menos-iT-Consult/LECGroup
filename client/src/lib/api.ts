import type { ApiErrorBody, FormQuestion } from '../types';

interface ApiError extends Error {
  data?: ApiErrorBody;
}

type RequestOptions = Omit<RequestInit, 'headers'> & { headers?: HeadersInit };

export const api = async <T,>(path: string, options: RequestOptions = {}): Promise<T> => {
  const res = await fetch(path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options
  });
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const body = data as ApiErrorBody;
    const err: ApiError = Object.assign(new Error(body.error || 'Request failed'), { data: body });
    throw err;
  }
  return data as T;
};

export function formatCustomAnswers(value: unknown): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return '';
  return Object.entries(value).map(([id, answer]) => {
    const text = Array.isArray(answer) ? answer.join(', ') : String(answer);
    return text ? `${id}: ${text}` : '';
  }).filter(Boolean).join(' · ');
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Request failed';
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof Error && 'data' in error;
}
