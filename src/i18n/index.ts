// English or Gujarati. The site is written in English; in Gujarati every text on its way to
// the screen passes through t() (see jsx-runtime.ts), which looks it up in gu.ts.
import { create } from 'zustand';
import { GU } from './gu';

export type Lang = 'en' | 'gu';
const KEY = 'utara-lang';

function first(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'en' || saved === 'gu') return saved;
  } catch { /* storage is blocked: go by the device */ }
  return navigator.language.toLowerCase().startsWith('gu') ? 'gu' : 'en';
}

const speak = (lang: Lang) => { document.documentElement.lang = lang; };

export const useLang = create<{ lang: Lang; setLang: (l: Lang) => void }>(set => ({
  lang: first(),
  setLang: lang => {
    try { localStorage.setItem(KEY, lang); } catch { /* it lasts until the page closes */ }
    speak(lang);
    set({ lang });
  },
}));
speak(useLang.getState().lang);

// ── Looking a text up ─────────────────────────────────────────────────────────
// {n} is a number or an amount, {a} any text, and (s) an s that may be missing.
const HOLES: Record<string, string> = { '{n}': '(-?₹?[\\d,]+)', '{a}': '(.+?)', '(s)': 's?' };
const pattern = (key: string) =>
  new RegExp(`^${key.split(/(\{n\}|\{a\}|\(s\))/).map(p => HOLES[p] ?? p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('')}$`, 's');
const fixed = (key: string) => key.replace(/\{[na]\}|\(s\)/g, '').length;

const PATTERNS = Object.entries(GU).filter(([key]) => /\{[na]\}|\(s\)/.test(key))
  .sort(([a], [b]) => fixed(b) - fixed(a)) // the one that says most goes first
  .map(([key, gu]) => ({ test: pattern(key), gu }));

const DAYS: Record<string, string> = { Mon: 'સોમ', Tue: 'મંગળ', Wed: 'બુધ', Thu: 'ગુરુ', Fri: 'શુક્ર', Sat: 'શનિ', Sun: 'રવિ' };
const MONTHS: Record<string, string> = {
  Jan: 'જાન્યુઆરી', Feb: 'ફેબ્રુઆરી', Mar: 'માર્ચ', Apr: 'એપ્રિલ', May: 'મે', Jun: 'જૂન', Jul: 'જુલાઈ', Aug: 'ઑગસ્ટ', Sep: 'સપ્ટેમ્બર', Oct: 'ઑક્ટોબર', Nov: 'નવેમ્બર', Dec: 'ડિસેમ્બર',
};
// For the small calendar leaf beside an event
const SHORT: Record<string, string> = {
  Jan: 'જાન્યુ', Feb: 'ફેબ્રુ', Mar: 'માર્ચ', Apr: 'એપ્રિ', May: 'મે', Jun: 'જૂન', Jul: 'જુલા', Aug: 'ઑગ', Sep: 'સપ્ટે', Oct: 'ઑક્ટો', Nov: 'નવે', Dec: 'ડિસે',
};
const DATE_WORD = /^(?:(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*|(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*|to|[\d:/]+)$/;

/** "Friday 25 December 2026", "10 to 14 Feb 2027": words and numbers of a date and nothing else */
function asDate(text: string): string | null {
  if (!/\d/.test(text)) return null;
  const parts = text.split(/([ ,]+)/);
  if (parts.length < 3) return null;
  let named = false;
  const out = parts.map((p, i) => {
    if (i % 2 || !p) return p;
    const m = DATE_WORD.exec(p);
    if (!m) return null;
    if (m[1]) return `${DAYS[m[1]]}વાર`;
    if (m[2]) { named = true; return MONTHS[m[2]]; }
    if (p !== 'to') return p;
    named = true;
    return 'થી';
  });
  return named && !out.includes(null) ? out.join('') : null;
}

const known = new Map<string, string>();
declare global { var utaraMissing: Set<string> | undefined } // the test collects here what has no translation

function look(text: string): string {
  const exact = GU[text] ?? SHORT[text];
  if (exact !== undefined) return exact;
  const date = asDate(text);
  if (date) return date;
  for (const { test, gu } of PATTERNS) {
    const m = test.exec(text);
    if (m) return gu.replace(/\{(\d)\}/g, (_, i: string) => gujarati(m[Number(i)] ?? ''));
  }
  // A list of short facts: each by itself
  for (const between of [', ', '; ', ' · ']) {
    if (text.includes(between)) return text.split(between).map(gujarati).join(between);
  }
  if (/[A-Za-z]{2}/.test(text)) globalThis.utaraMissing?.add(text);
  return text;
}

export function gujarati(text: string): string {
  // Numbers and Gujarati have nothing to look up
  if (!/[A-Za-z]/.test(text)) return text;
  let found = known.get(text);
  if (found === undefined) {
    const [, before, words, after] = /^(\s*)(.*?)(\s*)$/s.exec(text)!;
    found = before + look(words.replace(/\s+/g, ' ')) + after;
    if (known.size > 5000) known.clear();
    known.set(text, found);
  }
  return found;
}

/** The text in the language of the screen. */
export const t = (text: string) => (useLang.getState().lang === 'gu' ? gujarati(text) : text);
