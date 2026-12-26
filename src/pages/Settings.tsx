import { lazy, Suspense, useState } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { upiLink } from '../../shared/rules';
import type { AuditEntry, BeddingState, Settings as SettingsData } from '../../shared/types';
import LangSwitch from '../components/LangSwitch';
import { toast } from '../components/toast';
import { Button, Confirm, Loaded, Notice, PageHead, Segments, TextField, useAction } from '../components/ui';
import { api } from '../lib/api';
import { refresh, useApi } from '../lib/data';
import { useCan } from '../lib/session';
import { useWho } from '../lib/who';
import { useTheme, type Theme } from '../lib/theme';

const Qr = lazy(() => import('../components/Qr'));

export default function Settings() {
  const { theme, setTheme } = useTheme();
  const canEdit = useCan(ROUTES['PUT /api/settings']);
  const owner = useCan(ROUTES['GET /api/audit-logs']);
  const state = useApi<SettingsData>(canEdit ? '/api/settings' : null);
  const stock = useApi<BeddingState>(useCan(ROUTES['GET /api/bedding']) && canEdit ? '/api/bedding' : null).data;

  return (
    <div className="max-w-3xl">
      <PageHead title="Settings" />
      <div className="space-y-5">
        <section className="card p-5">
          <h2 className="text-[21px]">Language</h2>
          <p className="mt-1 mb-4 text-muted">Only for this device</p>
          <LangSwitch />
        </section>
        <section className="card p-5">
          <h2 className="text-[21px]">Appearance</h2>
          <p className="mt-1 mb-4 text-muted">Only for this device</p>
          <Segments<Theme> label="Appearance" value={theme} onChange={setTheme}
            options={[{ value: 'system', label: 'Same as device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </section>
        {canEdit && (
          <Loaded state={state} rows={3}>{s => <>
            {owner && <Upi key={s.upi.id + s.upi.name} upi={s.upi} />}
            <ListEditor name="roomTypes" title="Room types" note="The choices when you add a room in this event" one="room type" items={s.roomTypes} />
            <ListEditor name="beddingKinds" title="Bedding" note="What you give guests in this event. With nothing here, bookings and check-in don’t ask about bedding." one="kind of bedding" items={s.beddingKinds}
              empty="No bedding for this event" inUse={kind => {
                const [out, had] = [(stock?.out[kind] ?? 0) + (stock?.missing[kind] ?? 0), stock?.stock[kind] ?? 0];
                return out || had ? `${out} with guests or not returned, ${had} in stock. These numbers are kept, and show again if you add ${kind} again.` : '';
              }} />
            <ListEditor name="maintCategories" title="Service kinds" note="The choices when you add a ticket in this event" one="kind" items={s.maintCategories} />
          </>}</Loaded>
        )}
        {owner && <Log />}
      </div>
    </div>
  );
}

/** Where guests pay by UPI. Whoever changes this decides where the money goes, so only an Owner can. */
function Upi({ upi }: { upi: SettingsData['upi'] }) {
  const [id, setId] = useState(upi.id);
  const [name, setName] = useState(upi.name);
  const { busy, error, run } = useAction();
  const changed = id.trim() !== upi.id || name.trim() !== upi.name;
  return (
    <section className="card p-5">
      <h2 className="text-[21px]">UPI payments</h2>
      <p className="mt-1 mb-4 text-muted">Guests pay to this UPI ID in this event. The desk shows them a QR code with the exact amount.</p>
      {error && <Notice tone="red">{error}</Notice>}
      <form className="grid items-end gap-4 sm:grid-cols-2" onSubmit={e => {
        e.preventDefault();
        void run(async () => {
          await api('PUT', '/api/settings', { key: 'upi', value: { id, name } });
          refresh();
          toast(id.trim() ? 'The UPI ID is saved' : 'The UPI ID is removed');
        });
      }}>
        <TextField label="UPI ID" placeholder="name@bank" inputMode="email" autoCapitalize="none" spellCheck={false} maxLength={200} value={id} onChange={e => setId(e.target.value)} />
        <TextField label="Name on the account" maxLength={50} value={name} onChange={e => setName(e.target.value)} />
        <div className="sm:col-span-2"><Button type="submit" look="main" busy={busy} disabled={!changed}>Save UPI ID</Button></div>
      </form>
      {upi.id && !changed && (
        <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-line pt-5">
          <Suspense fallback={<div className="skeleton size-[140px]" />}><Qr size={140} text={upiLink(upi, 1, 'Test')} label="Test QR code for ₹1" /></Suspense>
          <p className="min-w-0 flex-1 basis-48 text-muted">Check it once: scan this with your phone. It should show your account and ₹1.</p>
        </div>
      )}
    </section>
  );
}

/** Each change saves at once, so there is no Save button to forget. */
function ListEditor({ name, title, note, one, items, empty, inUse }: {
  name: string; title: string; note: string; one: string; items: string[];
  /** what an empty list says; without it, one entry must stay */ empty?: string; /** what to know before this one is removed */ inUse?: (item: string) => string;
}) {
  const [removing, setRemoving] = useState('');
  const [text, setText] = useState('');
  const { busy, error, setError, run } = useAction();
  const save = (value: string[], done: string) => run(async () => {
    await api('PUT', '/api/settings', { key: name, value });
    setText('');
    refresh();
    toast(done);
  });
  const remove = (item: string) => save(items.filter(i => i !== item), `${item} is removed`);
  const add = () => {
    const value = text.replace(/\s+/g, ' ').trim();
    if (!value) return;
    if (items.some(i => i.toLowerCase() === value.toLowerCase())) return setError(`${value} is already in the list`);
    void save([...items, value], `${value} is added`);
  };
  return (
    <section className="card p-5">
      <h2 className="text-[21px]">{title}</h2>
      <p className="mt-1 mb-4 text-muted">{note}</p>
      {error && <Notice tone="red">{error}</Notice>}
      {!items.length && <p className="mb-4 rounded-[11px] bg-sunken px-4 py-3">{empty}</p>}
      {items.length > 0 && <ul className="mb-4 flex flex-wrap gap-2">
        {items.map(item => (
          <li key={item} className="flex items-center rounded-full border border-(--line-strong) pl-4">
            {item}
            <button className="grid size-10 place-items-center rounded-full text-muted hover:text-red disabled:opacity-40" disabled={busy || (!empty && items.length === 1)}
              aria-label={`Remove ${item}`} onClick={() => (inUse?.(item) ? setRemoving(item) : remove(item))}><X size={16} aria-hidden /></button>
          </li>
        ))}
      </ul>}
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); add(); }}>
        <input className="input" aria-label={`New ${one}`} placeholder={`New ${one}`} maxLength={30} value={text} onChange={e => setText(e.target.value)} />
        <Button type="submit" icon={Plus} busy={busy} disabled={!text.trim()}>Add</Button>
      </form>
      {removing && <Confirm title={`Remove ${removing}?`} action="Remove" look="danger" onClose={() => setRemoving('')} onConfirm={async () => { await remove(removing); }}>{inUse?.(removing)}</Confirm>}
    </section>
  );
}

const WORDS: Record<string, string> = {
  reserve: 'made a reservation', check_in: 'checked in', check_out: 'checked out', cancel: 'cancelled a reservation', take_payment: 'took a payment from',
  update_booking: 'edited a booking', delete_booking: 'deleted a booking', create_room: 'added room', update_room: 'edited room', delete_room: 'deleted room',
  create_ticket: 'added a ticket for', update_ticket: 'edited a ticket for', delete_ticket: 'deleted a ticket for',
  create_staff: 'added staff', update_staff: 'edited staff', delete_staff: 'removed staff',
  create_user: 'added user', update_user: 'edited user', add_user: 'added to the event', remove_user: 'removed from the event', delete_user: 'deleted the sign-in of',
  bedding_back: 'took bedding back from', add_bedding: 'added bedding', update_bedding: 'corrected bedding', delete_bedding: 'took bedding off the list', copy_event: 'copied rooms from',
  open_requests: 'opened the request link', close_requests: 'closed the request link', approve_request: 'approved the request of', refuse_request: 'refused the request of',
  create_event: 'added event', update_event: 'edited event', delete_event: 'deleted event',
  change_password: 'changed their password', update_settings: 'changed the settings',
};

function Log() {
  const who = useWho();
  const [open, setOpen] = useState(false);
  const state = useApi<AuditEntry[]>(open ? '/api/audit-logs' : null);
  return (
    <section className="card overflow-hidden">
      <button className="flex w-full items-center justify-between gap-3 p-5 text-left" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <span><span className="block text-[21px] font-semibold tracking-tight">Activity</span><span className="mt-1 block text-muted">Who changed what in this event, newest first</span></span>
        <ChevronDown size={20} className={`flex-none text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div className="max-h-[480px] overflow-y-auto border-t border-line">
          <Loaded state={state}>{list => list.length ? (
            <ul className="divide-y divide-line">
              {list.map(l => (
                <li key={l.id} className="px-5 py-3">
                  <div className="[overflow-wrap:anywhere]"><strong>{l.userEmail ? who(l.userEmail) : 'Someone'}</strong> {WORDS[l.action] ?? l.action.replaceAll('_', ' ')}{l.label && `: ${l.label}`}</div>
                  <div className="text-[14px] text-muted">{new Date(l.timestamp).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}</div>
                </li>
              ))}
            </ul>
          ) : <p className="p-5 text-muted">Nothing has changed yet.</p>}</Loaded>
        </div>
      )}
    </section>
  );
}
