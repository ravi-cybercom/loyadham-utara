// Keeps an open page up to date. One small question a minute says whether anything in the event changed;
// only then are the lists loaded again. That matters: Neon counts every byte it sends and every hour it is awake.
import { useEffect } from 'react';
import { api } from './api';
import { refresh } from './data';
import { useSession } from './session';

const EVERY = 60_000;
/** Nobody touched this screen for so long: ask far less often, so the database can sleep */
const IDLE = 10 * 60_000;
const EVERY_IDLE = 15 * 60_000;
/** Once in so many questions everything is loaded anyway, in case a change slipped through */
const ANYWAY = 15;

export function useChanges() {
  const eventId = useSession(s => s.eventId);
  const signedIn = useSession(s => !!s.token);
  useEffect(() => {
    if (!eventId || !signedIn) return;
    let known: string | undefined;
    let closed = false;
    let busy = false;
    let times = 0;
    let asked = 0;
    let touched = Date.now();
    const ask = async () => {
      if (busy || document.visibilityState !== 'visible') return;
      busy = true;
      asked = Date.now();
      try {
        const { version } = await api<{ version: string }>('GET', '/api/changes');
        if (closed) return;
        if ((known !== undefined && known !== version) || ++times % ANYWAY === 0) refresh();
        known = version;
      } catch { /* the page says it when its own lists can't load */ } finally { busy = false; }
    };
    const tick = () => { if (Date.now() - asked >= (Date.now() - touched > IDLE ? EVERY_IDLE : EVERY)) void ask(); };
    // Someone is back at the screen: what they see must be true at once
    const touch = () => { const away = Date.now() - touched > IDLE; touched = Date.now(); if (away) void ask(); };
    const seen = () => { if (document.visibilityState === 'visible') { touched = Date.now(); void ask(); } };
    void ask();
    const timer = setInterval(tick, 5000);
    const signs = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
    for (const s of signs) window.addEventListener(s, touch, { passive: true });
    document.addEventListener('visibilitychange', seen);
    return () => {
      closed = true;
      clearInterval(timer);
      for (const s of signs) window.removeEventListener(s, touch);
      document.removeEventListener('visibilitychange', seen);
    };
  }, [eventId, signedIn]);
}
