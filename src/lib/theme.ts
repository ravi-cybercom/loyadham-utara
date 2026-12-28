import { create } from 'zustand';

export type Theme = 'system' | 'light' | 'dark';
const KEY = 'utara-theme';

const stored = (): Theme => {
  try {
    const t = localStorage.getItem(KEY);
    if (t === 'light' || t === 'dark') return t;
  } catch { /* storage is blocked */ }
  return 'system';
};

const dark = window.matchMedia('(prefers-color-scheme: dark)');

/** The page where guests ask for a room is always light */
const alwaysLight = () => window.location.hash.startsWith('#/request/');

function apply(theme: Theme) {
  const on = !alwaysLight() && (theme === 'dark' || (theme === 'system' && dark.matches));
  if (on) document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', on ? '#141415' : '#f5f5f7');
  return on;
}

export const useTheme = create<{ theme: Theme; /** what is on the screen now */ dark: boolean; setTheme: (t: Theme) => void }>(set => ({
  theme: stored(),
  dark: apply(stored()),
  setTheme: theme => {
    try {
      if (theme === 'system') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, theme);
    } catch { /* storage is blocked */ }
    set({ theme, dark: apply(theme) });
  },
}));

const again = () => useTheme.setState(s => ({ dark: apply(s.theme) }));
dark.addEventListener('change', again);
// Someone who signs in after they looked at that page gets their own theme back
window.addEventListener('hashchange', again);
