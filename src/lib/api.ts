/**
 * The CrickRate website (Next.js on Vercel) is the app's only backend.
 * Third-party API keys (CricketData etc.) stay on the server — never in the app.
 *
 * Override the backend for local development with EXPO_PUBLIC_API_URL in .env.local,
 * e.g. EXPO_PUBLIC_API_URL=http://192.168.1.20:3000 (your PC's LAN IP, not localhost).
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'https://www.crickrate.com').replace(/\/$/, '');

const TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  signal?.addEventListener('abort', () => controller.abort());

  try {
    const res = await fetch(`${API_URL}${path}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new ApiError(`Server returned ${res.status}`, res.status);
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (controller.signal.aborted && !signal?.aborted) throw new ApiError('Request timed out');
    throw new ApiError('Could not reach CrickRate. Check your connection.');
  } finally {
    clearTimeout(timer);
  }
}

/** Turns a site-relative image path (e.g. "/teams/hd/india.png") into a full URL. */
export function absoluteUrl(path?: string | null): string | undefined {
  if (!path) return undefined;
  return path.startsWith('http') ? path : `${API_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}
