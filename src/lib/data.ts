import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

// What each address last answered, so a page opens with it and then updates.
const cache = new Map<string, unknown>();
export const clearCache = () => cache.clear();

const REFRESH = 'utara-refresh';
/** Tells every open page to load again, after a change or a press of Refresh. */
export const refresh = () => window.dispatchEvent(new Event(REFRESH));

const EVERY = 60_000;

export function useApi<T>(path: string | null) {
  const [state, setState] = useState<{ path: string | null; data?: T; error?: string }>(
    () => ({ path, data: path ? (cache.get(path) as T | undefined) : undefined }));

  // Answers can arrive out of order; only the newest question counts
  const asked = useRef(0);
  const load = useCallback(async () => {
    const mine = ++asked.current;
    if (!path) return;
    try {
      const data = await api<T>('GET', path);
      if (mine !== asked.current) return;
      const old = cache.get(path);
      const same = old !== undefined && JSON.stringify(old) === JSON.stringify(data);
      const next = same ? (old as T) : data;
      cache.set(path, next);
      setState({ path, data: next });
    } catch (e) {
      if (mine !== asked.current) return;
      setState(s => ({ path, data: s.path === path ? s.data : undefined, error: (e as Error).message }));
    }
  }, [path]);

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

  const mine = state.path === path;
  const data = mine ? state.data : path ? (cache.get(path) as T | undefined) : undefined;
  return { data, error: mine ? state.error : undefined, loading: data === undefined && !(mine && state.error), reload: load };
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
