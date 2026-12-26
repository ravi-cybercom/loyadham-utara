import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { useSession } from './session';

// What each address last answered in each event, so a page opens with it and then updates.
const cache = new Map<string, unknown>();
export const clearCache = () => cache.clear();

const REFRESH = 'utara-refresh';
/** Tells every open page to load again, after a change or a press of Refresh. */
export const refresh = () => window.dispatchEvent(new Event(REFRESH));

const EVERY = 60_000;

/** `keep` leaves the last page or search on the screen until the next one is here. */
export function useApi<T>(path: string | null, keep = false) {
  const eventId = useSession(s => s.eventId);
  const key = path && `${eventId} ${path}`;
  const [state, setState] = useState<{ key: string | null; data?: T; error?: string }>(
    () => ({ key, data: key ? (cache.get(key) as T | undefined) : undefined }));

  // Answers can arrive out of order; only the newest question counts
  const asked = useRef(0);
  const load = useCallback(async () => {
    const mine = ++asked.current;
    // Another event was opened a moment ago: its own load is on the way
    if (!path || !key || useSession.getState().eventId !== eventId) return;
    try {
      const data = await api<T>('GET', path);
      if (mine !== asked.current) return;
      const old = cache.get(key);
      const same = old !== undefined && JSON.stringify(old) === JSON.stringify(data);
      const next = same ? (old as T) : data;
      cache.set(key, next);
      setState({ key, data: next });
    } catch (e) {
      if (mine !== asked.current) return;
      setState(s => ({ key, data: s.key === key ? s.data : undefined, error: (e as Error).message }));
    }
  }, [path, key, eventId]);

  useEffect(() => {
    let current = true;
    const run = () => { if (current) void load(); };
    const whenSeen = () => { if (document.visibilityState === 'visible') run(); };
    run();
    // Other desks change the same data, so keep it up to date
    const timer = setInterval(whenSeen, EVERY);
    window.addEventListener(REFRESH, run);
    document.addEventListener('visibilitychange', whenSeen);
    return () => {
      current = false;
      clearInterval(timer);
      window.removeEventListener(REFRESH, run);
      document.removeEventListener('visibilitychange', whenSeen);
    };
  }, [load]);

  const mine = state.key === key;
  const kept = keep && key?.split('?')[0] === state.key?.split('?')[0] ? state.data : undefined;
  const now = mine ? state.data : key ? (cache.get(key) as T | undefined) : undefined;
  const data = now ?? kept;
  return { data, stale: now === undefined && data !== undefined, error: mine ? state.error : undefined, loading: data === undefined && !(mine && state.error), reload: load };
}

export function query(params: Record<string, string | number | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v));
  const text = q.toString();
  return text ? `?${text}` : '';
}

export function useDebounced<T>(value: T, ms = 350): T {
  const [slow, setSlow] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSlow(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return slow;
}
