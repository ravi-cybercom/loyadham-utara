import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarPlus, Download, Pencil, Plus, Trash2 } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { eventState, rupees, type EventState } from '../../shared/rules';
import type { Backup, EventDetails, EventInfo } from '../../shared/types';
import { DateTile, EventFacts, StateChip } from '../components/events';
import { DateField, SelectField } from '../components/fields';
import { toast } from '../components/toast';
import { Button, Chip, Count, Dialog, Empty, IconButton, Loaded, Notice, PageHead, Switch, TextArea, TextField, useAction } from '../components/ui';
import { api, refreshMe } from '../lib/api';
import { refresh, useApi } from '../lib/data';
import { backupSheets, saveExcel } from '../lib/excel';
import { useCan, useSession } from '../lib/session';

const GROUPS: [EventState, string][] = [['current', 'Running now'], ['upcoming', 'Upcoming'], ['past', 'Past']];
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/** Everything in the event as one Excel file, to keep. */
function BackupButton({ event, label = 'Backup' }: { event: EventInfo; label?: string }) {
  const { busy, error, run } = useAction();
  return <>
    <Button small icon={Download} busy={busy} onClick={() => run(async () => {
      await saveExcel(`${event.name} backup`, backupSheets(await api<Backup>('GET', `/api/events/${event.id}/backup`)));
      toast(`The backup of ${event.name} is in your downloads`);
    })}>{label}<span className="sr-only">: {event.name}</span></Button>
    {error && <span role="alert" className="w-full text-[14px] text-red">{error}</span>}
  </>;
}

export default function Events() {
  const state = useApi<EventDetails[]>('/api/events');
  const { eventId, openEvent } = useSession();
  const owner = useCan(ROUTES['POST /api/events']);
  const navigate = useNavigate();
  const [editing, setEditing] = useState<EventDetails | 'new' | null>(null);
  const [deleting, setDeleting] = useState<EventDetails | null>(null);
  const open = (e: EventInfo) => { openEvent(e.id); navigate('/'); };

  return (
    <>
      <PageHead title="Events" note={owner ? 'Each event has its own rooms, guests, staff, services, reports and settings' : 'The events you’re in'}>
        {owner && <Button look="main" icon={Plus} onClick={() => setEditing('new')}>Add event</Button>}
      </PageHead>
      <Loaded state={state}>{events => !events.length
        ? <div className="card"><Empty icon={CalendarPlus} title="Add your first event">Give it a name and a place, then add its rooms and people.</Empty></div>
        : (
          <div className="space-y-6">
            {GROUPS.map(([key, title]) => {
              const list = events.filter(e => eventState(e) === key);
              if (!list.length) return null;
              return (
                <section key={key}>
                  <h2 className="mb-3 text-[21px]">{title} <Count n={list.length} /></h2>
                  <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                    {list.map(e => (
                      <li key={e.id} className={`card flex flex-col gap-4 p-5 ${e.id === eventId ? '!border-(--accent)' : ''}`}>
                        <div className="flex items-start gap-3">
                          <DateTile date={e.startDate} on={e.id === eventId} />
                          <div className="min-w-0 flex-1">
                            <h3 className="mb-1.5 text-[19px] [overflow-wrap:anywhere]">{e.name}</h3>
                            <EventFacts event={e} />
                          </div>
                          {e.id === eventId ? <Chip tone="accent">Open</Chip> : <StateChip event={e} />}
                        </div>
                        <dl className="grid grid-cols-4 gap-1 rounded-[12px] border border-line px-1 py-2.5 text-center">
                          {([['Rooms', e.rooms], ['Bookings', e.bookings], ['Staying', e.staying], ['Users', e.people]] as const).map(([label, n]) => (
                            <div key={label} className="flex min-w-0 flex-col-reverse"><dt className="text-[12px] text-muted">{label}</dt><dd className="text-[18px] leading-tight font-semibold">{n}</dd></div>
                          ))}
                        </dl>
                        {owner && e.collected + e.due > 0 && <p className="text-[14px] text-muted"><strong className="text-ink">{rupees(e.collected)}</strong> received{e.due > 0 && `, ${rupees(e.due)} not paid yet`}</p>}
                        {e.notes && <p className="text-[14px] [overflow-wrap:anywhere]">{e.notes}</p>}
                        <div className="mt-auto flex min-h-11 flex-wrap items-center gap-2">
                          <Button small onClick={() => open(e)}>{e.id === eventId ? 'Go to Today' : 'Open event'}<span className="sr-only">: {e.name}</span></Button>
                          {owner && <BackupButton event={e} />}
                          {owner && (
                            <div className="-mr-2 ml-auto flex">
                              <IconButton icon={Pencil} label={`Edit ${e.name}`} onClick={() => setEditing(e)} />
                              <IconButton icon={Trash2} label={`Delete ${e.name}`} onClick={() => setDeleting(e)} />
                            </div>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </Loaded>
      {editing && <EventDialog event={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {deleting && <DeleteDialog event={deleting} onClose={() => setDeleting(null)} />}
    </>
  );
}

function EventDialog({ event, onClose }: { event?: EventDetails; onClose: () => void }) {
  const openEvent = useSession(s => s.openEvent);
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: event?.name ?? '', place: event?.place ?? '', startDate: event?.startDate ?? '', endDate: event?.endDate ?? '', notes: event?.notes ?? '',
  });
  const set = (patch: Partial<typeof form>) => setForm(f => ({ ...f, ...patch }));
  const { busy, error, run } = useAction();
  const others = useSession(s => s.events);
  const [copy, setCopy] = useState({ from: '', staff: false });
  return (
    <Dialog title={event ? 'Edit event' : 'Add an event'} onClose={onClose}
      onSubmit={() => run(async () => {
        const saved = await (event ? api<EventInfo>('PUT', `/api/events/${event.id}`, form) : api<EventInfo>('POST', '/api/events', { ...form, copyFrom: copy.from, copyStaff: copy.staff }));
        await refreshMe();
        onClose();
        if (event) {
          refresh();
          toast(`${saved.name} is updated`);
        } else {
          // Its rooms come next, to add them or look over the copied ones
          openEvent(saved.id);
          navigate('/rooms');
          toast(copy.from ? `${saved.name} is ready, with the copied rooms` : `${saved.name} is ready. Add its rooms first.`);
        }
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy}>{event ? 'Save event' : 'Add event'}</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <TextField label="Event name" wide required maxLength={100} value={form.name} onChange={e => set({ name: e.target.value })} />
        <TextField label="Place" wide required maxLength={100} value={form.place} onChange={e => set({ place: e.target.value })} />
        <DateField label="First day" required value={form.startDate} onChange={v => set({ startDate: v })} />
        <DateField label="Last day" required min={form.startDate} value={form.endDate} onChange={v => set({ endDate: v })} />
        {!event && others.length > 0 && (
          <div role="group" aria-label="Copy from another event" className="col-span-full space-y-3 rounded-[14px] border border-line p-4">
            <SelectField label="Rooms" value={copy.from} options={[{ value: '', label: 'Start with no rooms' }, ...others.map(e => ({ value: e.id, label: `Copy from ${e.name}` }))]}
              onChange={from => setCopy(c => ({ ...c, from }))} hint={copy.from ? 'With their prices, and the lists in Settings. No guests are copied.' : undefined} />
            {copy.from && <Switch label="Copy the staff too" checked={copy.staff} onChange={staff => setCopy(c => ({ ...c, staff }))} />}
          </div>
        )}
        <TextArea label="Notes (optional)" wide rows={2} maxLength={500} value={form.notes} onChange={e => set({ notes: e.target.value })} />
      </div>
    </Dialog>
  );
}

/** Too much goes with an event for one press, so its name has to be typed. */
function DeleteDialog({ event, onClose }: { event: EventDetails; onClose: () => void }) {
  const [name, setName] = useState('');
  const { busy, error, run } = useAction();
  return (
    <Dialog title={`Delete ${event.name}?`} width={460} onClose={onClose}
      onSubmit={() => run(async () => {
        await api('DELETE', `/api/events/${event.id}`, { name });
        await refreshMe();
        refresh();
        toast(`${event.name} is deleted`);
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="danger" type="submit" busy={busy} disabled={name !== event.name}>Delete event</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <p className="mb-4">
        This deletes {many(event.rooms, 'room')} and {many(event.bookings, 'booking')}, with the event’s guests, staff, services, reports and settings.
        It can’t be undone. People keep their sign-in, but lose their place in this event.
      </p>
      <div className="mb-5 rounded-[14px] border border-line p-4">
        <p className="mb-3 text-[14px]">Keep a copy first. It holds everything in one Excel file, but the site can’t load an event back from it.</p>
        <BackupButton event={event} label="Save a backup" />
      </div>
      <TextField label={`Type “${event.name}” to delete it`} autoComplete="off" value={name} onChange={e => setName(e.target.value)} />
    </Dialog>
  );
}
