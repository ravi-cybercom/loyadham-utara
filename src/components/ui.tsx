import {
  useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ComponentType, type FormEvent,
  type InputHTMLAttributes, type MouseEvent, type PointerEvent, type ReactNode, type Ref, type TextareaHTMLAttributes,
} from 'react';
import { AlertTriangle, LoaderCircle, Minus, Plus, X, Star } from 'lucide-react';
import { t } from '../i18n';
import { useOver } from '../lib/session';
import { PHONE_FAULT, phoneDigits } from '../../shared/rules';
import type { Bedding as Counts, BookingStatus, OccupancyStatus, TicketPriority, TicketStatus } from '../../shared/types';

type Icon = ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean }>;

// ── Buttons ───────────────────────────────────────────────────────────────────
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  look?: 'main' | 'quiet' | 'danger';
  small?: boolean;
  busy?: boolean;
  icon?: Icon;
}
/** `edits`: this button changes something in the event, so it is off once the event is over */
interface Edits { edits?: boolean }
const OVER = 'This event has ended, so nothing in it can be changed';

export function Button({ look = 'quiet', small, busy, icon: Icon, children, className = '', disabled, type = 'button', edits, ...rest }: ButtonProps & Edits) {
  const off = useOver() && !!edits;
  return (
    <button type={type} className={`btn btn-${look} ${small ? 'btn-small' : ''} ${className}`} disabled={disabled || busy || off} aria-busy={busy} title={off ? OVER : undefined} {...rest}>
      {busy ? <LoaderCircle size={17} className="animate-spin" aria-hidden /> : Icon && <Icon size={17} aria-hidden />}
      {children}
    </button>
  );
}

export function IconButton({ icon: Icon, label, className = '', disabled, edits, ...rest }: { icon: Icon; label: string } & Edits & ButtonHTMLAttributes<HTMLButtonElement>) {
  const off = useOver() && !!edits;
  return (
    <button type="button" className={`icon-btn ${className}`} aria-label={label} title={off ? OVER : label} disabled={disabled || off} {...rest}>
      <Icon size={19} aria-hidden />
    </button>
  );
}

/** Everything inside is grey and off once the event is over. */
export const Editable = ({ children }: { children: ReactNode }) => <fieldset disabled={useOver()} className="contents">{children}</fieldset>;

// ── Form fields ───────────────────────────────────────────────────────────────
export function Field({ label, hint, wide, children }: { label: string; hint?: ReactNode; wide?: boolean; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className={`min-w-0 ${wide ? 'col-span-full' : ''}`}>
      <label htmlFor={id} className="mb-1 block text-[14px] font-semibold">{label}</label>
      {children(id)}
      {hint && <div className="mt-1 text-[13px] text-muted">{hint}</div>}
    </div>
  );
}

type Own = { label: string; hint?: ReactNode; wide?: boolean };

export const TextField = ({ label, hint, wide, ...rest }: Own & InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) => (
  <Field {...{ label, hint, wide }}>{id => <input id={id} className="input" autoComplete="off" {...rest} />}</Field>
);

/** Ten digits and nothing else. +91, a leading 0 and spaces fall away, also from a number they paste. */
export function PhoneField({ label = 'Phone', value, onChange, ...rest }: Omit<Own, 'label'> & { label?: string; value: string; onChange: (v: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  const input = useRef<HTMLInputElement>(null);
  const [first] = useState(value); // an older number may stay as it is
  const fault = value && value !== first && value.length !== 10 ? PHONE_FAULT : '';
  useEffect(() => { input.current?.setCustomValidity(t(fault)); }, [fault]);
  return <TextField ref={input} label={label} type="tel" inputMode="numeric" value={value} onChange={e => onChange(phoneDigits(e.target.value).slice(0, 10))} {...rest} />;
}

export const TextArea = ({ label, hint, wide, ...rest }: Own & TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <Field {...{ label, hint, wide }}>{id => <textarea id={id} className="input" rows={3} {...rest} />}</Field>
);

export function Stepper({ label, value, onChange, max = 99 }: { label: string; value: number; onChange: (n: number) => void; max?: number }) {
  return (
    <div role="group" aria-label={label} className="rounded-[11px] border border-line p-2 text-center">
      <div className="text-[14px] text-muted [overflow-wrap:anywhere]">{label}</div>
      <div className="flex items-center justify-between">
        <IconButton icon={Minus} label={`One ${label.toLowerCase()} less`} disabled={value <= 0} onClick={() => onChange(Math.max(0, value - 1))} className="disabled:opacity-30" />
        <output className="text-lg font-semibold">{value}</output>
        <IconButton icon={Plus} label={`One ${label.toLowerCase()} more`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} className="disabled:opacity-30" />
      </div>
    </div>
  );
}

/** A counter for each kind of bedding; nothing at all where there is no kind. */
export function Bedding({ kinds, value, onChange, title = 'Bedding given', max, hint }: {
  kinds: string[]; value: Counts; onChange: (e: Counts) => void; title?: string; hint?: string; /** no more than this of each */ max?: Counts;
}) {
  if (!kinds.length) return null;
  return (
    <fieldset className="col-span-full min-w-0">
      <legend className="mb-1 text-[14px] font-semibold">{title}</legend>
      <div className="grid grid-cols-3 gap-2 max-[380px]:grid-cols-1">
        {kinds.map(k => <Stepper key={k} label={k} value={value[k] ?? 0} max={max?.[k]} onChange={n => onChange({ ...value, [k]: n })} />)}
      </div>
      {hint && <p className="mt-1.5 text-[13px] text-muted">{hint}</p>}
    </fieldset>
  );
}

export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      <span>
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-[14px] text-muted">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span aria-hidden className="relative h-7 w-12 flex-none rounded-full bg-(--line-strong) transition-colors after:absolute after:top-0.5 after:left-0.5 after:size-6 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-(--accent-fill) peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-(--accent)" />
    </label>
  );
}

export function Segments<T extends string>({ label, value, options: list, onChange }: {
  label: string; value: T; options: readonly { value: T; label: string; count?: number }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {list.map(o => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}{o.count !== undefined && <span className="font-normal text-muted">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ── Chips ─────────────────────────────────────────────────────────────────────
export type Tone = 'green' | 'amber' | 'red' | 'purple' | 'blue' | 'grey' | 'accent';

export const Chip = ({ tone, icon: Icon, children }: { tone: Tone; icon?: Icon; children: ReactNode }) => (
  <span className="chip" style={{ background: `var(--${tone}-soft)`, color: `var(--${tone})` }}>
    {Icon && <Icon size={13} aria-hidden />}{children}
  </span>
);

/** The badge of an important guest; nothing for everyone else. Its name comes from Settings, so it isn't translated. */
export const Badge = ({ name }: { name: string }) => (name
  ? <span className="chip chip-gold"><Star size={13} className="flex-none fill-current" aria-hidden /><span className="truncate" translate="no">{name}</span></span> : null);

export const BOOKING_TONE: Record<BookingStatus, Tone> = { 'Checked In': 'green', Reserved: 'blue', 'Checked Out': 'grey', Cancelled: 'red' };
export const OCCUPANCY_TONE: Record<OccupancyStatus, Tone> = { Vacant: 'green', Partial: 'amber', Full: 'red', Overbooked: 'purple' };
export const PRIORITY_TONE: Record<TicketPriority, Tone> = { Low: 'grey', Medium: 'blue', High: 'amber', Critical: 'red' };
export const TICKET_TONE: Record<TicketStatus, Tone> = { Reported: 'amber', 'In Process': 'blue', Completed: 'green' };
export const BookingChip = ({ status }: { status: BookingStatus }) => <Chip tone={BOOKING_TONE[status]}>{status}</Chip>;

// ── Page pieces ───────────────────────────────────────────────────────────────
/** How many there are, beside a heading */
export const Count = ({ n }: { n: ReactNode }) => (
  <span className="ml-1 inline-block min-w-6 rounded-full bg-accent-soft px-2 text-center align-middle text-[14px] leading-6 font-semibold tracking-normal text-accent">{n}</span>
);

/** A press on the row itself: its buttons do their own work, and marking a phone number to copy it isn't a press. */
export const pressed = (e: MouseEvent) => !(e.target as Element).closest('button, a, input') && !window.getSelection()?.toString();

/** A wide table that scrolls inside its card, by finger, mouse or arrow keys. */
export const Scroll = ({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) => (
  <div role="region" aria-label={label} tabIndex={0} className={`relative overflow-auto ${className}`}>{children}</div>
);

export function PageHead({ title, note, beside, children }: { title: string; note?: ReactNode; /** puts the note on the title's own line */ beside?: boolean; children?: ReactNode }) {
  return (
    <div className="no-print mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className={`min-w-0 ${beside ? 'flex flex-wrap items-baseline gap-x-3' : ''}`}>
        <h1 className="text-[28px] md:text-[34px]">{title}</h1>
        {note && <p className={`text-muted ${beside ? 'md:text-[17px]' : 'mt-1'}`}>{note}</p>}
      </div>
      {children && <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, note, alert }: { label: string; value: ReactNode; note?: ReactNode; alert?: boolean }) {
  return (
    <div className="card px-5 py-4">
      <div className="text-[14px] text-muted">{label}</div>
      <div className={`text-[30px] leading-tight font-semibold tracking-tight ${alert ? 'text-red' : ''}`}>{value}</div>
      {note && <div className="text-[14px] text-muted">{note}</div>}
    </div>
  );
}

export function Empty({ icon: Icon, title, children }: { icon: Icon; title: string; children?: ReactNode }) {
  return (
    <div className="px-6 py-12 text-center">
      <Icon size={32} className="mx-auto mb-3 text-muted" aria-hidden />
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-1 text-muted">{children}</div>}
    </div>
  );
}

/** Shows the loading, failed and ready states the same way on every page. */
export function Loaded<T>({ state, rows = 5, children }: {
  state: { data?: T; error?: string; loading: boolean; reload: () => void }; rows?: number; children: (data: T) => ReactNode;
}) {
  if (state.data !== undefined) {
    return (
      <>
        {state.error && <Notice tone="amber">{state.error} You’re seeing what was loaded last.</Notice>}
        {children(state.data)}
      </>
    );
  }
  if (state.error) {
    return (
      <div className="card">
        <Empty icon={AlertTriangle} title="This page couldn’t load">
          <p className="mb-4">{state.error}</p>
          <Button onClick={() => state.reload()}>Try again</Button>
        </Empty>
      </div>
    );
  }
  return (
    <div className="card space-y-4 p-5" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton h-9" style={{ width: `${100 - (i % 3) * 14}%` }} />)}
    </div>
  );
}

export const Notice = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <div role={tone === 'red' ? 'alert' : 'status'} className="mb-4 rounded-[11px] px-4 py-3 text-[15px]" style={{ background: `var(--${tone}-soft)`, color: `var(--${tone})` }}>
    {children}
  </div>
);

/** `top` stands over a list and always says how much there is; the one under it only helps when there are more pages. */
export function Pager({ page, pages, total, onPage, top }: { page: number; pages: number; total: number; onPage: (p: number) => void; top?: boolean }) {
  if (top ? !total : pages <= 1) return null;
  return (
    <nav aria-label={top ? 'Pages of this list' : 'More results'} className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-line px-4 ${top ? 'border-b py-2' : 'border-t py-3'}`}>
      <span className="text-[14px] text-muted">Page {page} of {pages}, {total} in all</span>
      <div className="flex gap-2">
        <Button small disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
        <Button small disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
      </div>
    </nav>
  );
}

// ── Dialogs ───────────────────────────────────────────────────────────────────
export function Dialog({ title, note, width = 520, onClose, children, footer, onSubmit }: {
  title: ReactNode; note?: ReactNode; width?: number; onClose: () => void; children: ReactNode; footer?: ReactNode;
  onSubmit?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = ''; };
  }, []);

  // A press on the dimmed page around it closes it. One that starts or ends inside doesn't,
  // such as marking text, and with a list open the first press closes only the list.
  const pressed = useRef(false);
  const around = (e: MouseEvent<HTMLDialogElement> | PointerEvent<HTMLDialogElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return e.target === e.currentTarget && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom);
  };

  const inner = (
    <>
      <header className="flex flex-none items-start justify-between gap-3 border-b border-line py-3 pr-2 pl-5">
        <div className="min-w-0 py-1.5">
          <h2 id={titleId} className="text-[20px]">{title}</h2>
          {note && <div className="mt-0.5 text-[15px] text-muted">{note}</div>}
        </div>
        <IconButton icon={X} label="Close" onClick={onClose} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">{children}</div>
      {footer && <footer className="flex flex-none flex-wrap justify-end gap-2 border-t border-line px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))] max-sm:[&>button]:flex-1">{footer}</footer>}
    </>
  );
  return (
    <dialog ref={ref} className="dialog no-print" aria-labelledby={titleId} style={{ ['--dialog-width' as string]: `${width}px` }}
      onPointerDown={e => { pressed.current = around(e) && !e.currentTarget.querySelector('.drop'); }}
      onClick={e => { if (pressed.current && around(e)) onClose(); pressed.current = false; }}
      onCancel={e => { e.preventDefault(); onClose(); }}>
      {onSubmit
        ? <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(); }}>{inner}</form>
        : inner}
    </dialog>
  );
}

/** Asks once before something that is hard to take back. */
export function Confirm({ title, children, action, look = 'main', onConfirm, onClose }: {
  title: string; children?: ReactNode; action: string; look?: 'main' | 'danger'; onConfirm: () => Promise<unknown>; onClose: () => void;
}) {
  const { busy, error, run } = useAction();
  return (
    <Dialog title={title} width={420} onClose={onClose} footer={<>
      <Button onClick={onClose}>Go back</Button>
      <Button look={look} busy={busy} onClick={() => run(async () => { await onConfirm(); onClose(); })}>{action}</Button>
    </>}>
      {error && <Notice tone="red">{error}</Notice>}
      {children}
    </Dialog>
  );
}

/** Runs one action at a time and keeps its error to show beside the form. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  const run = async (work: () => Promise<unknown>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}
