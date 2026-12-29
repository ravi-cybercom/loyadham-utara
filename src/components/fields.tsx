// Dropdowns, date fields and the panel they open. The browser's own ones look
// different on every device and write dates the American way.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type HTMLAttributes, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { t } from '../i18n';
import { addDays, isDate, showDate, today } from '../../shared/dates';
import { Button, Field } from './ui';

interface DropProps extends HTMLAttributes<HTMLElement> {
  anchor: RefObject<HTMLElement | null>;
  /** a list is as wide as its field and scrolls; other panels keep their own size */
  list?: boolean; /** its right side in line with the field's */ end?: boolean;
  children: ReactNode;
}

/** A panel under (or over) its field. It sits above everything, open dialogs too. */
export function Drop({ anchor, list, end, children, className = '', ...rest }: DropProps) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showPopover?.();
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      if (!a) return;
      const width = document.documentElement.clientWidth;
      if (list) el.style.minWidth = `${a.width}px`;
      el.style.maxWidth = `${width - 16}px`;
      // On a phone the keyboard covers the lower part of the page
      const seen = window.visualViewport;
      const bottom = seen && seen.scale <= 1.01 ? Math.min(window.innerHeight, seen.offsetTop + seen.height) : window.innerHeight;
      const at = el.scrollTop;
      el.style.maxHeight = '';
      const below = bottom - a.bottom - 14;
      const above = a.top - 14;
      const up = el.offsetHeight > below && above > below;
      const inside = (at: number, size: number, room: number) => `${Math.max(8, Math.min(at, room - size - 8))}px`;
      if (list || el.offsetHeight <= Math.max(above, below)) {
        el.style.maxHeight = `${Math.min(list ? 320 : 640, up ? above : below)}px`;
        el.style.top = `${up ? a.top - el.offsetHeight - 6 : a.bottom + 6}px`;
        el.style.left = inside(end ? a.right - el.offsetWidth : a.left, el.offsetWidth, width);
      } else {
        // Too tall for either side: beside the field, or over it, but all of it in view
        el.style.maxHeight = `${bottom - 16}px`;
        el.style.top = inside(a.top, el.offsetHeight, bottom);
        el.style.left = inside(a.right + 6 + el.offsetWidth < width ? a.right + 6 : a.left, el.offsetWidth, width);
      }
      // Measuring it at full height took it back to its start
      el.scrollTop = at;
    };
    // The page moved under it; its own scrolling changes nothing about its place
    const moved = (e: Event) => { if (!(e.target instanceof Node && el.contains(e.target))) place(); };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(el);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', moved, true);
    window.visualViewport?.addEventListener('resize', place);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', moved, true);
      window.visualViewport?.removeEventListener('resize', place);
    };
  }, [anchor, list, end]);
  // A press inside must not take the focus from the field, as losing it closes the panel
  return <div ref={ref} popover="manual" className={`drop no-print ${className}`} onMouseDown={e => e.preventDefault()} {...rest}>{children}</div>;
}

/** Closes when the focus leaves the field and its panel. */
export const leaving = (close: () => void) => (e: React.FocusEvent<HTMLElement>) => {
  if (!e.currentTarget.contains(e.relatedTarget)) close();
};

export type Option<T extends string = string> = T | { value: T; label: string };
const both = <T extends string>(o: Option<T>) => (typeof o === 'string' ? { value: o, label: o as string } : o);

// ── Dropdown ──────────────────────────────────────────────────────────────────
interface SelectProps<T extends string> {
  id?: string; label?: string; value: T; options: readonly Option<T>[]; onChange: (v: T) => void;
  disabled?: boolean; className?: string; describedBy?: string;
}

export function Select<T extends string>({ id, label, value, options, onChange, disabled, className = '', describedBy }: SelectProps<T>) {
  const own = useId();
  const listId = `${own}-list`;
  const list = useMemo(() => options.map(both), [options]);
  const chosen = list.findIndex(o => o.value === value);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const typed = useRef({ text: '', when: 0 });

  // The mouse marks a choice too, but only the keys may move the list
  const byKey = useRef(true);
  useEffect(() => {
    if (open && byKey.current) document.getElementById(`${own}-${at}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, at, own]);

  const show = () => { byKey.current = true; setAt(Math.max(0, chosen)); setOpen(true); };
  const pick = (i: number) => {
    setOpen(false);
    if (list[i] && list[i].value !== value) onChange(list[i].value);
  };
  const keys = (e: KeyboardEvent) => {
    byKey.current = true;
    const go = (i: number) => { e.preventDefault(); if (open) setAt(Math.max(0, Math.min(list.length - 1, i))); else show(); };
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home' && open) go(0);
    else if (e.key === 'End' && open) go(list.length - 1);
    else if ((e.key === 'Enter' || e.key === ' ') && open) { e.preventDefault(); pick(at); }
    else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.when < 700 ? typed.current.text : '') + e.key.toLowerCase(), when: now };
      const hit = list.findIndex(o => o.label.toLowerCase().startsWith(typed.current.text));
      if (hit >= 0) { setAt(hit); setOpen(true); }
    }
  };

  return (
    <div className={`min-w-0 ${className}`} onBlur={leaving(() => setOpen(false))}>
      <button ref={button} id={id} type="button" role="combobox" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={listId}
        aria-activedescendant={open ? `${own}-${at}` : undefined} aria-describedby={describedBy} disabled={disabled}
        className="input select" onKeyDown={keys}
        onClick={e => { e.currentTarget.focus(); if (open) setOpen(false); else show(); }}>
        <span className="min-w-0 flex-1 truncate">{list[chosen]?.label ?? value}</span>
        <ChevronDown size={17} aria-hidden className={`flex-none text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <Drop anchor={button} list id={listId} role="listbox" aria-label={label ?? 'Choices'}>
          {list.map((o, i) => (
            <div key={o.value} id={`${own}-${i}`} role="option" aria-selected={i === chosen} data-at={i === at || undefined}
              className="option" onMouseMove={() => { if (i !== at) { byKey.current = false; setAt(i); } }} onClick={() => pick(i)}>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{o.label}</span>
              {i === chosen && <Check size={17} className="flex-none text-accent" aria-hidden />}
            </div>
          ))}
        </Drop>
      )}
    </div>
  );
}

type Own = { label: string; hint?: ReactNode; wide?: boolean };

export const SelectField = <T extends string>({ label, hint, wide, ...rest }: Own & Omit<SelectProps<T>, 'id' | 'label'>) => (
  <Field {...{ label, hint, wide }}>{id => <Select id={id} {...rest} />}</Field>
);

/** A filter above a list: its first choice says what it filters. */
export function Filter({ all, label, value, options, onChange }: { all: string; label?: string; value: string; options: readonly Option[]; onChange: (v: string) => void }) {
  const list = useMemo(() => [{ value: '', label: all }, ...options], [all, options]);
  const look = `filter ${value ? 'filter-on' : ''}`;
  if (label) return <SelectField label={label} className={look} value={value} options={list} onChange={onChange} />;
  return <Select label={all} className={`${look} sm:min-w-40`} value={value} options={list} onChange={onChange} />;
}

/** The box to find something in a list. */
export function SearchBox({ label, value, onChange, className = '' }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <div className={`relative min-w-0 ${className}`}>
      <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" aria-hidden />
      <input type="search" className="input !pl-10.5" aria-label={label} placeholder={label} value={value} onChange={e => onChange(e.target.value)} />
    </div>
  );
}

/** Many filters would push the list off a phone's screen, so there they wait behind one button. */
export function Filters({ count, onClear, className, children }: { count: number; onClear: () => void; className: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-5">
      <div className={`flex gap-2 sm:hidden ${open ? 'mb-3' : ''}`}>
        <Button small icon={SlidersHorizontal} aria-expanded={open} onClick={() => setOpen(o => !o)}>Filters{count > 0 && ` (${count})`}</Button>
        {count > 0 && <Button small icon={X} onClick={onClear}>Clear</Button>}
      </div>
      <div className={`${className} ${open ? '' : 'max-sm:hidden'}`}>
        {children}
        {count > 0 && <Button small icon={X} className="justify-self-start max-sm:hidden" onClick={onClear}>Clear {count} filter{count > 1 ? 's' : ''}</Button>}
      </div>
    </div>
  );
}

/** A long filter: type to find a choice. The first one takes the filter off. */
export function PickField({ label, all, none, value, options, onChange }: { label: string; all: string; none: string; value: string; options: readonly { value: string; note?: string }[]; onChange: (v: string) => void }) {
  const [text, setText] = useState<string | null>(null); // while they look
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const open = text !== null;
  const words = (text ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  // "g101" finds G-101
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\d]/gu, '');
  const found = options.filter(o => words.every(w => `${o.value} ${o.note ?? ''}`.toLowerCase().includes(w) || (plain(w) !== '' && plain(o.value).includes(plain(w)))));
  const list = words.length ? found : [{ value: '', note: undefined }, ...found];
  const show = () => { if (!open) { setText(''); setAt(Math.max(0, options.findIndex(o => o.value === value) + 1)); } };
  const pick = (v: string) => { setText(null); if (v !== value) onChange(v); };
  const go = (i: number) => {
    const next = Math.max(0, Math.min(list.length - 1, i));
    setAt(next);
    document.getElementById(`${input.current?.id}-${next}`)?.scrollIntoView({ block: 'nearest' });
  };
  useEffect(() => { if (open) document.querySelector(`[id="${input.current?.id}-list"] [data-at]`)?.scrollIntoView({ block: 'nearest' }); }, [open]);

  return (
    <Field label={label}>{id => (
      <div className={`filter relative ${value ? 'filter-on' : ''}`} onBlur={leaving(() => setText(null))}>
        <input ref={input} id={id} className="input select !pr-10" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={open && list[at] ? `${id}-${at}` : undefined} autoComplete="off" placeholder={open && value ? value : all} value={text ?? value}
          onClick={show}
          onChange={e => { setText(e.target.value); setAt(0); }}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); if (open) go(at + 1); else show(); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); if (open) go(at - 1); }
            else if (e.key === 'Enter' && open) { e.preventDefault(); if (list[at]) pick(list[at].value); }
            else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setText(null); }
          }} />
        <ChevronDown size={17} aria-hidden className={`pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
        {open && (
          <Drop anchor={input} list id={`${id}-list`} role="listbox" aria-label={label}>
            {list.map((o, i) => (
              <div key={o.value} id={`${id}-${i}`} role="option" aria-selected={o.value === value} data-at={i === at || undefined} className="option" onClick={() => pick(o.value)}>
                <span className="[overflow-wrap:anywhere]">{o.value || all}</span>
                {o.note && <span className="min-w-0 flex-1 truncate text-[14px] font-normal text-muted">{o.note}</span>}
                {o.value === value && <Check size={17} className="ml-auto flex-none text-accent" aria-hidden />}
              </div>
            ))}
            {!list.length && <div className="px-3 py-2.5 text-muted">{none}</div>}
          </Drop>
        )}
      </div>
    )}</Field>
  );
}

// ── Free text with suggestions ────────────────────────────────────────────────
export function SuggestField({ label, hint, wide, value, options = [], suggest, maxLength, required, onChange }: Own & {
  value: string; required?: boolean; options?: readonly string[]; /** in place of the options that hold what they typed; Enter takes the first that starts with it */ suggest?: (typed: string) => string[];
  maxLength?: number; onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const found = suggest ? suggest(value) : options.filter(o => o !== value && (options.includes(value) || o.toLowerCase().includes(value.trim().toLowerCase())));
  const shown = open && found.length > 0;
  const pick = (v: string) => { onChange(v); setOpen(false); };
  useEffect(() => {
    if (shown && at >= 0) document.getElementById(`${input.current?.id}-${at}`)?.scrollIntoView({ block: 'nearest' });
  }, [shown, at]);
  return (
    <Field {...{ label, wide }} hint={!shown && hint}>{id => (
      <div onBlur={leaving(() => setOpen(false))}>
        <input ref={input} id={id} className="input" role="combobox" aria-expanded={shown} aria-controls={`${id}-list`} aria-autocomplete="list" autoComplete="off"
          aria-activedescendant={shown && at >= 0 ? `${id}-${at}` : undefined} maxLength={maxLength} required={required} value={value}
          onClick={() => { setAt(-1); setOpen(true); }}
          onChange={e => {
            const typed = e.target.value;
            onChange(typed);
            const q = typed.trim().toLowerCase();
            setAt(q && suggest?.(typed)[0]?.toLowerCase().startsWith(q) ? 0 : -1);
            setOpen(true);
          }}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); if (shown) setAt(i => Math.min(found.length - 1, i + 1)); else setOpen(true); }
            else if (e.key === 'ArrowUp' && shown) { e.preventDefault(); setAt(i => Math.max(-1, i - 1)); }
            else if (e.key === 'Enter' && shown && at >= 0) { e.preventDefault(); pick(found[at]); }
            else if (e.key === 'Escape' && shown) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
          }} />
        {shown && (
          <Drop anchor={input} list id={`${id}-list`} role="listbox" aria-label={label}>
            {found.map((o, i) => (
              <div key={o} id={`${id}-${i}`} role="option" aria-selected={i === at} data-at={i === at || undefined} className="option" onClick={() => pick(o)}>{o}</div>
            ))}
          </Drop>
        )}
      </div>
    )}</Field>
  );
}

// ── Dates ─────────────────────────────────────────────────────────────────────
/** 24/12/2026, 24-12-26 or 2026-12-24 -> 2026-12-24. Short years only once they stopped typing. */
function readDate(text: string, shortYear: boolean): string | null {
  const t = text.trim();
  if (isDate(t)) return t;
  const m = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4}|\d{2})$/.exec(t);
  if (!m || (m[3].length === 2 && !shortYear)) return null;
  const date = `${m[3].length === 2 ? '20' : ''}${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return isDate(date) ? date : null;
}

/** Puts the slashes in, so a phone's number keys are enough. */
function withSlashes(text: string, before: string): string {
  if (text.length <= before.length || !/^[\d/.\- ]*$/.test(text) || /^\d{4}-/.test(text)) return text;
  // Someone who types the slash too gets one, not two
  return text.replace(/[.\- ]/g, '/').replace(/\/{2,}/g, '/')
    .replace(/^(\d)\//, '0$1/').replace(/^(\d\d)\/(\d)\//, '$1/0$2/')
    .replace(/^(\d\d)(?=\d)/, '$1/').replace(/^(\d\d\/\d\d)(?=\d)/, '$1/')
    .replace(/^(\d\d|\d\d\/\d\d)$/, '$1/').slice(0, 10);
}

interface DateProps extends Own { value: string; onChange: (v: string) => void; min?: string; max?: string; required?: boolean }

export function DateField({ label, hint, wide, value, onChange, min, max, required }: DateProps) {
  const [text, setText] = useState<string | null>(null); // while they type
  const [open, setOpen] = useState<'typing' | 'calendar' | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const shown = text ?? (value ? showDate(value) : '');

  const fault = text && !readDate(text, true) ? 'Write the date as day/month/year, like 24/12/2026'
    : value && min && value < min ? `Choose ${showDate(min)} or later`
    : value && max && value > max ? `Choose ${showDate(max)} or earlier` : '';
  useEffect(() => { input.current?.setCustomValidity(t(fault)); }, [fault]);

  const close = (back = false) => { setOpen(null); if (back) input.current?.focus(); };
  const pick = (date: string) => { setText(null); onChange(date); close(true); };

  return (
    <Field {...{ label, hint, wide }}>{id => (
      <div ref={box} className="relative" onKeyDown={e => { if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); close(true); } }}
        onBlur={leaving(() => {
          close();
          const date = text && readDate(text, true);
          if (date) { onChange(date); setText(null); } else if (text === '') setText(null);
        })}>
        <input ref={input} id={id} className="input !pr-11" inputMode="numeric" autoComplete="off" placeholder="dd/mm/yyyy" required={required} aria-invalid={!!fault || undefined}
          value={shown}
          onClick={() => { if (window.matchMedia('(pointer: fine)').matches) setOpen(o => o ?? 'typing'); }}
          onChange={e => {
            const next = withSlashes(e.target.value, shown);
            const date = readDate(next, false);
            if (date) { setText(null); onChange(date); } else { setText(next); if (!next) onChange(''); }
          }}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setOpen('calendar'); }
            // 1/1/27 is a date once they say they're done
            const date = e.key === 'Enter' && text && readDate(text, true);
            if (date) { setText(null); onChange(date); setOpen(null); }
          }} />
        <button type="button" className="absolute top-0 right-0 grid size-11 place-items-center rounded-[11px] text-muted hover:text-ink" aria-label={`Open the calendar for ${label}`} aria-expanded={!!open}
          onClick={() => { if (open) close(true); else setOpen('calendar'); }}><CalendarDays size={18} aria-hidden /></button>
        {open && <Calendar anchor={box} label={label} value={value} min={min} max={max} focus={open === 'calendar'} onPick={pick} clear={!required} />}
      </div>
    )}</Field>
  );
}

const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthName = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** The same day some months away, or that month's last day. */
function addMonths(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, last));
  return first.toISOString().slice(0, 10);
}

function Calendar({ anchor, label, value, min, max, focus, clear, onPick }: {
  anchor: RefObject<HTMLElement | null>; label: string; value: string; min?: string; max?: string; focus: boolean; clear: boolean; onPick: (d: string) => void;
}) {
  const now = today();
  const start = value || (min && min > now ? min : max && max < now ? max : now);
  const [at, setAt] = useState(start);
  const [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); if (value) setAt(value); } // typed another date meanwhile
  const grid = useRef<HTMLDivElement>(null);
  const [moving, setMoving] = useState(focus);
  useEffect(() => { if (moving) grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus(); }, [at, moving]);

  const first = `${at.slice(0, 8)}01`;
  const skip = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const off = (d: string) => (!!min && d < min) || (!!max && d > max);
  const turn = (n: number) => { setMoving(false); setAt(d => addMonths(d, n)); };
  const step: Record<string, (d: string) => string> = {
    ArrowLeft: d => addDays(d, -1), ArrowRight: d => addDays(d, 1), ArrowUp: d => addDays(d, -7), ArrowDown: d => addDays(d, 7),
    PageUp: d => addMonths(d, -1), PageDown: d => addMonths(d, 1),
  };
  const arrows = 'grid size-9 place-items-center rounded-[9px] text-muted hover:bg-sunken hover:text-ink';

  return (
    <Drop anchor={anchor} role="dialog" aria-label={`Calendar for ${label}`} className="w-[308px] p-3">
      <div className="mb-2 flex items-center">
        <button type="button" className={arrows} aria-label="Year before" onClick={() => turn(-12)}><ChevronsLeft size={18} aria-hidden /></button>
        <button type="button" className={arrows} aria-label="Month before" onClick={() => turn(-1)}><ChevronLeft size={18} aria-hidden /></button>
        <div className="flex-1 text-center text-[15px] font-semibold" aria-live="polite">{monthName(at)}</div>
        <button type="button" className={arrows} aria-label="Next month" onClick={() => turn(1)}><ChevronRight size={18} aria-hidden /></button>
        <button type="button" className={arrows} aria-label="Next year" onClick={() => turn(12)}><ChevronsRight size={18} aria-hidden /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-[12px] text-muted" aria-hidden>{WEEK.map(d => <span key={d} className="py-1">{d}</span>)}</div>
      <div ref={grid} className="grid grid-cols-7" onKeyDown={e => {
        if (!step[e.key]) return;
        e.preventDefault();
        e.stopPropagation();
        setMoving(true);
        setAt(step[e.key]);
      }}>
        {Array.from({ length: 42 }, (_, i) => {
          const d = addDays(first, i - skip);
          const other = d.slice(0, 7) !== at.slice(0, 7);
          return (
            <button key={d} type="button" className="day" tabIndex={d === at ? 0 : -1} disabled={off(d)} aria-label={longDay(d)} aria-pressed={d === value}
              aria-current={d === now ? 'date' : undefined} data-other={other || undefined} onClick={() => onPick(d)}>{Number(d.slice(8))}</button>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between gap-2 border-t border-line pt-3">
        {clear ? <Button small disabled={!value} onClick={() => onPick('')}>Clear</Button> : <span />}
        <Button small disabled={off(now)} onClick={() => onPick(now)}>Today</Button>
      </div>
    </Drop>
  );
}
