import { HttpError } from '../../shared/rules';
import { useSession } from './session';

const configured = import.meta.env.VITE_API_URL as string | undefined;

/** No server was given at build time, so the site runs on test data in this browser. */
export const TEST_MODE = !configured;
const BASE = (configured ?? '').replace(/\/+$/, '');

export { HttpError };

export async function api<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const { token, signOut } = useSession.getState();
  try {
    if (TEST_MODE) {
      const { demoRequest } = await import('./demo');
      return (await demoRequest(method, path, body, token)) as T;
    }
    return await send<T>(method, path, body, token);
  } catch (e) {
    // Only for the sign-in that made this request; someone may have signed in since
    if (e instanceof HttpError && e.status === 401 && token && useSession.getState().token === token) signOut();
    throw e;
  }
}

async function send<T>(method: string, path: string, body: unknown, token: string | null): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new HttpError(0, navigator.onLine ? 'Can’t reach the server. Please try again.' : 'You’re offline. Check your connection and try again.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw new HttpError(res.ok ? 502 : res.status, data?.error ?? 'The server gave an answer this site can’t read.', data?.code);
  return data as T;
}
