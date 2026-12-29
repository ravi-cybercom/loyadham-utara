import { lazy, Suspense, useState } from 'react';
import { Check, ChevronDown, Pencil, Plus, Trash2, X } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { canGo, upiLink, usedBy, type ListKey, type Uses } from '../../shared/rules';
import type { AuditEntry, Settings as SettingsData } from '../../shared/types';
import LangSwitch from '../components/LangSwitch';
import { toast } from '../components/toast';
import { Button, Confirm, Editable, IconButton, Loaded, Notice, PageHead, Segments, Switch, TextField, useAction } from '../components/ui';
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
  const uses = useApi<Uses>(canEdit ? '/api/settings/uses' : null).data;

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
          <Loaded state={state} rows={3}>{s => <Editable><div className="space-y-5">
            {owner && <Upi key={s.upi.id + s.upi.name} upi={s.upi} />}
            {owner && <BedsByDate on={s.bedsByDate} />}
            <ListEditor list="roomTypes" title="Room types" note="The choices when you add a room in this event" one="room type" items={s.roomTypes} uses={uses} />
            <ListEditor list="badges" title="Guest badges" note="Marks for important guests in this event, such as VIP. Their room shows the badge, and you’re asked before someone without a badge is added to it. With nothing here, badges don’t show anywhere."
              one="badge" items={s.badges} uses={uses} empty="No badges for this event" />
            <ListEditor list="beddingKinds" title="Bedding" note="What you give guests in this event. With nothing here, bookings and check-in don’t ask about bedding." one="kind of bedding" items={s.beddingKinds} uses={uses} empty="No bedding for this event" />
            <ListEditor list="maintCategories" title="Service kinds" note="The choices when you add a ticket in this event" one="kind" items={s.maintCategories} uses={uses} />
          </div></Editable>}</Loaded>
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

/** How this event counts its beds. It saves at once, and can be turned back at any time. */
function BedsByDate({ on }: { on: boolean }) {
  const { error, run } = useAction();
  const [shown, setShown] = useState(on);
  return (
    <section className="card p-5">
      <h2 className="mb-2 text-[21px]">Beds</h2>
      {error && <Notice tone="red">{error}</Notice>}
      <Switch label="Count beds by date" checked={shown} onChange={value => {
        setShown(value);
        void run(async () => {
          try {
            await api('PUT', '/api/settings', { key: 'bedsByDate', value });
          } catch (e) {
            setShown(!value);
            throw e;
          }
          refresh();
          toast(value ? 'Beds are counted by date now' : 'Every booking takes a bed right away now');
        });
      }} hint={shown ? 'A bed is taken only on the days of the booking, and is free again on the day the guest leaves. Occupancy lets you choose a day.'
        : 'Off: every guest and reservation takes a bed right away, whatever their dates are'} />
    </section>
  );
}

/** Each change saves at once, so there is no Save button to forget. What is in use can get another name, but only bedding can go then. */
function ListEditor({ list, title, note, one, items, uses, empty }: {
  list: ListKey; title: string; note: string; one: string; items: string[]; uses?: Uses; /** what an empty list says; without it, one entry must stay */ empty?: string;
}) {
  const [text, setText] = useState('');
  const [renaming, setRenaming] = useState({ item: '', to: '' });
  const [removing, setRemoving] = useState('');
  const { busy, error, setError, run } = useAction();
  const send = async (change: { add: string } | { remove: string } | { rename: string; to: string }, done: string) => {
    await api('PUT', '/api/settings', { key: list, ...change });
    if ('add' in change) setText('');
    if ('rename' in change) setRenaming({ item: '', to: '' });
    refresh();
    toast(done);
  };
  const save = (...change: Parameters<typeof send>) => run(() => send(...change));
  const inUse = uses?.[list][removing];
  const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();
  const taken = (name: string, except = '') => items.some(i => i !== except && i.toLowerCase() === name.toLowerCase());
  const add = () => {
    const name = tidy(text);
    if (!name) return;
    if (taken(name)) return setError(`${name} is already in the list`);
    void save({ add: name }, `${name} is added`);
  };
  const rename = () => {
    const { item } = renaming;
    const to = tidy(renaming.to);
    if (!to) return;
    if (to === item) return setRenaming({ item: '', to: '' });
    if (taken(to, item)) return setError(`${to} is already in the list`);
    void save({ rename: item, to }, `${item} is now called ${to}`);
  };
  return (
    <section className="card p-5">
      <h2 className="text-[21px]">{title}</h2>
      <p className="mt-1 mb-4 text-muted">{note}</p>
      {error && <Notice tone="red">{error}</Notice>}
      {!items.length && <p className="mb-4 rounded-[11px] bg-sunken px-4 py-3">{empty}</p>}
      {items.length > 0 && <ul className="mb-4 divide-y divide-line rounded-[14px] border border-line">
        {items.map(item => {
          const by = usedBy(uses?.[list][item]);
          const last = !empty && items.length === 1;
          return (
            <li key={item} className="px-4 py-1.5">
              {renaming.item === item ? (
                <form className="flex items-center gap-1 py-1" onSubmit={e => { e.preventDefault(); rename(); }}>
                  <input className="input" aria-label={`New name for ${item}`} autoFocus maxLength={30} value={renaming.to} onFocus={e => e.target.select()}
                    onChange={e => setRenaming({ item, to: e.target.value })} onKeyDown={e => { if (e.key === 'Escape') setRenaming({ item: '', to: '' }); }} />
                  <IconButton type="submit" icon={Check} label={`Save the new name of ${item}`} disabled={busy || !tidy(renaming.to)} />
                  <IconButton icon={X} label="Keep the old name" onClick={() => setRenaming({ item: '', to: '' })} />
                </form>
              ) : (
                <div className="flex min-h-11 items-center gap-1">
                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <span className="mr-2 font-semibold">{item}</span>
                    <span className="text-[14px] text-muted">{!uses ? '' : by ? `Used by ${by}` : last ? 'One must stay in the list' : 'Not used yet'}</span>
                  </div>
                  <IconButton icon={Pencil} label={`Rename ${item}`} disabled={busy} onClick={() => { setError(''); setRenaming({ item, to: item }); }} />
                  {uses && (!by || canGo(list)) && !last && <IconButton icon={Trash2} label={`Remove ${item}`} disabled={busy} onClick={() => { setError(''); if (by) setRemoving(item); else void save({ remove: item }, `${item} is removed`); }} />}
                </div>
              )}
            </li>
          );
        })}
      </ul>}
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); add(); }}>
        <input className="input" aria-label={`New ${one}`} placeholder={`New ${one}`} maxLength={30} value={text} onChange={e => setText(e.target.value)} />
        <Button type="submit" icon={Plus} busy={busy} disabled={!text.trim()}>Add</Button>
      </form>
      {removing && (
        <Confirm title={`Remove ${removing}?`} action="Remove" look="danger" onClose={() => setRemoving('')} onConfirm={() => send({ remove: removing }, `${removing} is removed`)}>
          <div className="space-y-2">
            <p>New bookings and check-in won’t ask for it any more.</p>
            {inUse?.lot && <p>Its stock no longer shows in Services. It comes back if you add the same name again.</p>}
            {inUse?.booking && <p>Bookings that had it keep it. Services shows it until every guest has given it back.</p>}
          </div>
        </Confirm>
      )}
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
  backup_event: 'saved a backup of', create_event: 'added event', update_event: 'edited event', delete_event: 'deleted event',
  change_password: 'changed their password', update_settings: 'changed the settings', add_option: 'added to the lists in Settings', rename_option: 'renamed in Settings', remove_option: 'removed from the lists in Settings',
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
