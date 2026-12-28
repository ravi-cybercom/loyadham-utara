import { useMemo, useState } from 'react';
import { BedDouble, Copy, FileUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { today } from '../../shared/dates';
import { bedsFor, rupees } from '../../shared/rules';
import type { RoomWithCounts, Settings } from '../../shared/types';
import { bedsText, FOR, ForChip } from '../components/bookings';
import { ExportButton, ImportDialog } from '../components/excel';
import { MoneyField } from '../components/payments';
import { Filter, SearchBox, SelectField, SuggestField } from '../components/fields';
import { toast } from '../components/toast';
import { Button, Chip, Confirm, Dialog, Empty, IconButton, Loaded, Notice, PageHead, Segments, Switch, TextArea, TextField, useAction } from '../components/ui';
import { api } from '../lib/api';
import { refresh, useApi } from '../lib/data';
import { roomSheet } from '../lib/excel';
import { useCan, useEvent, useSession } from '../lib/session';

const unique = (list: string[]) => [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b));

const WHO = [{ value: 'Men', label: 'Only for men' }, { value: 'Women', label: 'Only for women' }, { value: 'Anyone', label: 'For anyone' }];

export default function Rooms() {
  const state = useApi<RoomWithCounts[]>('/api/rooms');
  const canEdit = useCan(ROUTES['POST /api/rooms']);
  const [q, setQ] = useState('');
  const [dorm, setDorm] = useState('');
  const [type, setType] = useState('');
  const [who, setWho] = useState('');
  const split = !!state.data?.some(r => r.forGender);
  const [importing, setImporting] = useState(false);
  const [copying, setCopying] = useState(false);
  const several = useSession(s => s.events.length > 1);
  const canCopy = useCan(ROUTES['POST /api/events/:id/copy']) && several;
  const [editing, setEditing] = useState<RoomWithCounts | 'new' | null>(null);
  const [deleting, setDeleting] = useState<RoomWithCounts | null>(null);
  const rooms = useMemo(() => state.data ?? [], [state.data]);
  const dorms = useMemo(() => unique(rooms.map(r => r.dormName)), [rooms]);
  const types = useMemo(() => unique(rooms.map(r => r.type)), [rooms]);
  const shown = rooms.filter(r => (!dorm || r.dormName === dorm) && (!type || r.type === type) && (!who || !split || FOR[r.forGender] === who) && r.number.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <>
      <PageHead title="Rooms" note={state.data && `${rooms.length} room${rooms.length === 1 ? '' : 's'}, ${rooms.reduce((n, r) => n + r.capacity, 0)} beds`}>
        {rooms.length > 0 && <ExportButton name="rooms" sheets={() => [roomSheet(shown)]} />}
        {canEdit && <Button edits icon={FileUp} onClick={() => setImporting(true)}>Import</Button>}
        {canEdit && <Button edits look="main" icon={Plus} onClick={() => setEditing('new')}>Add room</Button>}
      </PageHead>
      <div className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <SearchBox label="Room number" className="max-sm:col-span-2 sm:w-60" value={q} onChange={setQ} />
        <Filter all="All buildings" value={dorm} options={dorms} onChange={setDorm} />
        <Filter all="All types" value={type} options={types} onChange={setType} />
        {split && <Filter all="Men and women" value={who} options={WHO} onChange={setWho} />}
      </div>
      <Loaded state={state}>{() => (
        <div className="card overflow-hidden">
          {shown.length ? (
            <table className="table table-cards table-short">
              <thead><tr><th>Room</th><th>Building</th><th>Type</th><th>For</th><th className="num">Floor</th><th className="num">Beds</th><th className="num">Price a guest</th><th>Now</th>{canEdit && <th><span className="sr-only">Actions</span></th>}</tr></thead>
              <tbody>
                {shown.map(r => {
                  const beds = bedsText(r);
                  return (
                    <tr key={r.id}>
                      <td className="lead font-semibold">{r.number}</td>
                      <td data-label="Building" className={r.dormName ? '' : 'max-md:hidden'}>{r.dormName || '–'}</td>
                      <td data-label="Type">{r.type}</td>
                      <td data-label="For" className={r.forGender ? '' : 'max-md:hidden'}>{r.forGender ? <ForChip room={r} /> : <span className="text-muted">Anyone</span>}</td>
                      <td data-label="Floor" className="num">{r.floor}</td>
                      <td data-label="Beds" className="num">{r.capacity}</td>
                      <td data-label="Price a guest" className={`num ${r.price ? '' : 'max-md:hidden'}`}>{r.price ? rupees(r.price) : <span className="text-muted">Free</span>}</td>
                      <td data-label="Now" className="side"><Chip tone={beds.tone}>{beds.text}</Chip></td>
                      {canEdit && (
                        <td className="actions">
                          <IconButton edits icon={Pencil} label={`Edit room ${r.number}`} onClick={() => setEditing(r)} />
                          <IconButton edits icon={Trash2} label={`Delete room ${r.number}`} onClick={() => setDeleting(r)} />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : <Empty icon={BedDouble} title={rooms.length ? 'No room matches' : 'No rooms yet'}>{!rooms.length && canEdit && 'Add your first room to start taking guests.'}
            {!rooms.length && canCopy && <div className="mt-4"><Button edits icon={Copy} onClick={() => setCopying(true)}>Copy from another event</Button></div>}</Empty>}
        </div>
      )}</Loaded>
      {editing && <RoomDialog room={editing === 'new' ? undefined : editing} dorms={dorms} onClose={() => setEditing(null)} />}
      {importing && <ImportDialog kind="rooms" onClose={() => setImporting(false)} />}
      {copying && <CopyDialog onClose={() => setCopying(false)} />}
      {deleting && (
        <Confirm title={`Delete room ${deleting.number}?`} action="Delete room" look="danger" onClose={() => setDeleting(null)} onConfirm={async () => {
          await api('DELETE', `/api/rooms/${deleting.id}`);
          refresh();
          toast(`Room ${deleting.number} is deleted`);
        }}>Past stays in this room stay in Guests. To stop using it for a while, close it instead.</Confirm>
      )}
    </>
  );
}

/** Brings the rooms of an earlier event into this one. */
function CopyDialog({ onClose }: { onClose: () => void }) {
  const event = useEvent()!;
  const others = useSession(s => s.events).filter(e => e.id !== event.id);
  const [from, setFrom] = useState(others[0]?.id ?? '');
  const [staff, setStaff] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <Dialog title="Copy from another event" width={460} onClose={onClose}
      onSubmit={() => run(async () => {
        const done = await api<{ rooms: number; staff: number }>('POST', `/api/events/${event.id}/copy`, { from, staff });
        refresh();
        toast(`${done.rooms} room${done.rooms === 1 ? ' is' : 's are'} copied${staff ? `, with ${done.staff} staff` : ''}`);
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy}>Copy</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <div className="space-y-4">
        <SelectField label="Event" value={from} options={others.map(e => ({ value: e.id, label: e.name }))} onChange={setFrom} hint="Its rooms and prices, and the lists in Settings. No guests are copied." />
        <Switch label="Copy the staff too" checked={staff} onChange={setStaff} />
      </div>
    </Dialog>
  );
}

function RoomDialog({ room, dorms, onClose }: { room?: RoomWithCounts; dorms: string[]; onClose: () => void }) {
  const settings = useApi<Settings>('/api/settings').data;
  const [form, setForm] = useState({
    number: room?.number ?? '', dormName: room?.dormName ?? '', type: room?.type ?? '', floor: String(room?.floor ?? 1),
    capacity: String(room?.capacity ?? 4), active: room?.active ?? true, description: room?.description ?? '', forGender: room?.forGender ?? '',
    charge: !!room?.price, price: room?.price ? String(room.price) : '',
  });
  const set = (patch: Partial<typeof form>) => setForm(f => ({ ...f, ...patch }));
  const { busy, error, run } = useAction();
  const known = settings?.roomTypes ?? [];
  const types = form.type && !known.includes(form.type) ? [form.type, ...known] : known;
  const taken = room ? bedsFor(room, [{ from: today(), to: '' }]).taken : 0;

  return (
    <Dialog title={room ? `Edit room ${room.number}` : 'Add a room'} onClose={onClose}
      onSubmit={() => run(async () => {
        const { charge, price, ...rest } = form;
        const body = { ...rest, price: charge ? Number(price) : 0, type: form.type || types[0], floor: Number(form.floor), capacity: Number(form.capacity) };
        await (room ? api('PUT', `/api/rooms/${room.id}`, body) : api('POST', '/api/rooms', body));
        refresh();
        toast(room ? `Room ${form.number} is updated` : `Room ${form.number} is added`);
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy}>Save room</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <TextField label="Room number" required maxLength={20} readOnly={!!room} value={form.number} onChange={e => set({ number: e.target.value })} hint={room && 'The number can’t change, as bookings use it'} />
        <SelectField label="Type" options={types} value={form.type || types[0]} onChange={v => set({ type: v })} />
        <SuggestField label="Building" wide maxLength={50} options={dorms} value={form.dormName} onChange={dormName => set({ dormName })} />
        <TextField label="Beds" type="number" inputMode="numeric" required min={1} max={500} value={form.capacity} onChange={e => set({ capacity: e.target.value })}
          hint={taken > Number(form.capacity) ? `${taken} beds are taken, so it will show as overbooked` : undefined} />
        <TextField label="Floor" type="number" inputMode="numeric" required min={-5} max={100} value={form.floor} onChange={e => set({ floor: e.target.value })} />
        <div className="col-span-full">
          <div className="mb-1 text-[14px] font-semibold">Who can stay here?</div>
          <Segments label="Who can stay here?" value={form.forGender} onChange={forGender => set({ forGender })}
            options={[{ value: '', label: 'Anyone' }, { value: 'Male', label: 'Only men' }, { value: 'Female', label: 'Only women' }]} />
          {form.forGender && <p className="mt-1 text-[13px] text-muted">Children can stay here with a parent</p>}
        </div>
        <div role="group" aria-label="Price" className="col-span-full space-y-3 rounded-[14px] border border-line p-4">
          <Switch label="Charge for this room" hint="Each guest pays once for their stay" checked={form.charge} onChange={charge => set({ charge })} />
          {form.charge && <MoneyField label="Price per guest" min={1} value={form.price} onChange={price => set({ price })}
            hint={taken > 0 ? 'Guests already in this room who haven’t paid will owe this price too' : undefined} />}
        </div>
        <TextArea label="Notes" wide rows={2} maxLength={500} value={form.description} onChange={e => set({ description: e.target.value })} />
        <div className="col-span-full"><Switch label="Open for guests" hint={form.active ? 'New guests can be added' : 'No new guests; people already here stay'} checked={form.active} onChange={active => set({ active })} /></div>
      </div>
    </Dialog>
  );
}
