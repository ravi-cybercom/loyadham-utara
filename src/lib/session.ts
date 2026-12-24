import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { can, type Rule } from '../../shared/access';
import type { User } from '../../shared/types';
import { clearCache } from './data';

interface Session {
  token: string | null;
  user: User | null;
  signIn: (token: string, user: User) => void;
  setUser: (user: User) => void;
  signOut: () => void;
}

export const useSession = create<Session>()(
  persist(
    set => ({
      token: null,
      user: null,
      signIn: (token, user) => { clearCache(); set({ token, user }); },
      setUser: user => set({ user }),
      signOut: () => { clearCache(); set({ token: null, user: null }); },
    }),
    { name: 'utara-session', partialize: ({ token, user }) => ({ token, user }) },
  ),
);

/** Whether the person signed in may do this. The server checks again. */
export const useCan = (rule: Rule) => can(useSession(s => s.user), rule);
