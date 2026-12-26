import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { can, permissionSet, type Rule } from '../../shared/access';
import { isOver, sortEvents } from '../../shared/rules';
import type { Me, MyEvent, User } from '../../shared/types';
import { clearCache } from './data';

interface Session {
  token: string | null;
  /** the person, with their rights in the open event */
  user: User | null;
  events: MyEvent[];
  eventId: string | null;
  signIn: (token: string, me: Me) => void;
  setMe: (me: Me) => void;
  openEvent: (id: string) => void;
  signOut: () => void;
}

/** Keeps the open event while it exists, or else opens the one running now. */
function inEvent({ user, events }: Me, wanted: string | null): Pick<Session, 'user' | 'events' | 'eventId'> {
  const event = events.find(e => e.id === wanted) ?? sortEvents(events)[0];
  const rights = event ?? { role: user.role, permissions: permissionSet(user.role === 'Owner' ? 'all' : []) };
  return { events, eventId: event?.id ?? null, user: { ...user, role: rights.role, permissions: rights.permissions } };
}

export const useSession = create<Session>()(
  persist(
    set => ({
      token: null,
      user: null,
      events: [],
      eventId: null,
      signIn: (token, me) => { clearCache(); set(s => ({ token, ...inEvent(me, s.eventId) })); },
      setMe: me => set(s => inEvent(me, s.eventId)),
      openEvent: id => set(s => (s.user ? inEvent({ user: s.user, events: s.events }, id) : s)),
      signOut: () => { clearCache(); set({ token: null, user: null, events: [] }); },
    }),
    {
      name: 'utara-session',
      version: 2, // before events there was no list of them: sign in once more
      partialize: ({ token, user, events, eventId }) => ({ token, user, events, eventId }),
    },
  ),
);

/** Whether the person signed in may do this. The server checks again. */
export const useCan = (rule: Rule) => can(useSession(s => s.user), rule);
export const useEvent = () => useSession(s => s.events.find(e => e.id === s.eventId));
/** Whether the open event's last day has passed: then it can only be looked at. */
export const useOver = () => { const event = useEvent(); return !!event && isOver(event); };
