import { HttpError } from '../../shared/rules';
import type { Me } from '../../shared/types';
import { useSession } from './session';

const configured = import.meta.env.VITE_API_URL as string | undefined;

/** No server was given at build time, so the site runs on test data in this browser. */
export const TEST_MODE = !configured;
const BASE = (configured ?? '').replace(/\/+$/, '');

export { HttpError };

export async function api<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const { token, eventId, signOut } = useSession.getState();
  try {
    if (TEST_MODE) {
      const { demoRequest } = await import('./demo');
      return (await demoRequest(method, path, body, token, eventId)) as T;
    }
    return await send<T>(method, path, body, token, eventId);
  } catch (e) {
    // Only for the sign-in that made this request; someone may have signed in since
    if (e instanceof HttpError && e.status === 401 && token && useSession.getState().token === token) signOut();
    // The event was deleted, or this person was taken off it
    if (e instanceof HttpError && e.code === 'NO_EVENT') void refreshMe();
    throw e;
  }
}

/** Picks up changed events and rights. */
export async function refreshMe() {
  const { token } = useSession.getState();
  if (!token) return;
  const me = await api<Me>('GET', '/api/auth/me').catch(() => null);
  if (me && useSession.getState().token === token) useSession.getState().setMe(me);
}

// What the server last answered, with its mark. It then says only "the same" when nothing changed.
const answers = new Map<string, { tag: string; data: unknown }>();
export const forgetAnswers = () => answers.clear();
const KEPT = 40;

async function send<T>(method: string, path: string, body: unknown, token: string | null, eventId: string | null): Promise<T> {
  const key = `${eventId} ${path}`;
  const old = method === 'GET' ? answers.get(key) : undefined;
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(eventId ? { 'X-Event': eventId } : {}),
        ...(old ? { 'If-None-Match': old.tag } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new HttpError(0, navigator.onLine ? 'Can’t reach the server. Please try again.' : 'You’re offline. Check your connection and try again.');
  }
  if (res.status === 304 && old) return structuredClone(old.data) as T;
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw new HttpError(res.ok ? 502 : res.status, data?.error ?? 'The server gave an answer this site can’t read.', data?.code);
  const tag = res.headers.get('ETag');
  if (method === 'GET' && tag) {
    answers.delete(key); // so that the newest is last
    answers.set(key, { tag, data });
    if (answers.size > KEPT) answers.delete(answers.keys().next().value!);
  }
  return data as T;
}
