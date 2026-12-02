/**
 * The CrickRate website (Next.js on Vercel) is the app's only backend.
 * Third-party API keys (CricketData etc.) stay on the server — never in the app.
 *
 * Override the backend for local development with EXPO_PUBLIC_API_URL in .env.local,
 * e.g. EXPO_PUBLIC_API_URL=http://192.168.1.20:3000 (your PC's LAN IP, not localhost).
 */
import { getCurrentIdToken } from '@/features/auth/firebase-auth';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'https://www.crickrate.com').replace(/\/$/, '');

const TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    /** The JSON error body, for endpoints that send details (e.g. needFrom). */
    readonly data?: Record<string, unknown> | null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Send the signed-in user's Firebase ID token. Throws 401 if nobody is signed in. */
  auth?: boolean;
  signal?: AbortSignal;
};

export async function apiRequest<T>(path: string, { method = 'GET', body, auth, signal }: RequestOptions = {}) {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = await getCurrentIdToken();
    if (!token) throw new ApiError('Please sign in first', 401);
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  signal?.addEventListener('abort', () => controller.abort());

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    if (controller.signal.aborted && !signal?.aborted) throw new ApiError('Request timed out');
    throw new ApiError('Could not reach CrickRate. Check your connection.');
  } finally {
    clearTimeout(timer);
  }

  const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok) throw new ApiError(json?.error ?? `Server returned ${res.status}`, res.status, json as Record<string, unknown> | null);
  if (json === null) throw new ApiError('Unexpected response from server', res.status);
  return json as T;
}

export function apiGet<T>(path: string, signal?: AbortSignal) {
  return apiRequest<T>(path, { signal });
}

/** Turns a site-relative image path (e.g. "/teams/hd/india.png") into a full URL. */
export function absoluteUrl(path?: string | null): string | undefined {
  if (!path) return undefined;
  return path.startsWith('http') ? path : `${API_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}
