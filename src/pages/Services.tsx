import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Pencil, Plus, Trash2, Wrench } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { showDate } from '../../shared/dates';
import { PRIORITIES, TICKET_STATUSES } from '../../shared/rules';
import type { RoomWithCounts, Settings, Ticket, TicketStatus } from '../../shared/types';
import { DateField, SelectField } from '../components/fields';
import { RoomPicker } from '../components/bookings';
import BeddingStock from '../components/BeddingStock';
import { toast } from '../components/toast';
import {
  Button, Chip, Confirm, Dialog, Empty, IconButton, Loaded, Notice, PageHead, PRIORITY_TONE, Segments,
  TextArea, TextField, TICKET_TONE, useAction,
} from '../components/ui';
import { api } from '../lib/api';
import { refresh, useApi } from '../lib/data';
import { useCan } from '../lib/session';
import { useWho } from '../lib/who';

type Show = 'open' | TicketStatus;

export default function Services() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'bedding' ? 'bedding' : 'repairs';
  const tabs = (
    <Segments label="Kind of service" value={tab} onChange={v => setParams(v === 'bedding' ? { tab: v } : {}, { replace: true })}
      options={[{ value: 'repairs', label: 'Repairs' }, { value: 'bedding', label: 'Bedding' }]} />
  );
  return tab === 'bedding' ? <BeddingStock tabs={tabs} /> : <Repairs tabs={tabs} />;
}

function Repairs({ tabs }: { tabs: ReactNode }) {
  const state = useApi<Ticket[]>('/api/maintenance');
  const canDelete = useCan(ROUTES['DELETE /api/maintenance/:id']);
  const [show, setShow] = useState<Show>('open');
  const [editing, setEditing] = useState<Ticket | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Ticket | null>(null);
  const all = state.data ?? [];
  const matches = (t: Ticket, s: Show) => (s === 'open' ? t.status !== 'Completed' : t.status === s);

  return (
    <>
      <PageHead title="Services" note="Repairs and cleaning for the rooms">
        {tabs}
        <Button edits look="main" icon={Plus} onClick={() => setEditing('new')}>New ticket</Button>
      </PageHead>
      <div className="mb-4">
        <Segments label="Show tickets" value={show} onChange={setShow}
          options={([['open', 'All open'], ['Reported', 'Reported'], ['In Process', 'In process'], ['Completed', 'Completed']] as const)
            .map(([value, label]) => ({ value, label, count: all.filter(t => matches(t, value)).length }))} />
      </div>
      <Loaded state={state}>{tickets => {
        const list = tickets.filter(t => matches(t, show));
        if (!list.length) return <div className="card"><Empty icon={Wrench} title={show === 'open' ? 'Nothing needs fixing' : 'No tickets here'} /></div>;
        return (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.map(t => (
              <li key={t.id} className="card flex flex-col gap-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div><div className="text-[19px] font-semibold tracking-tight">Room {t.roomNo}</div><div className="text-[14px] text-muted">{t.category}</div></div>
                  <Chip tone={TICKET_TONE[t.status]}>{t.status === 'In Process' ? 'In process' : t.status}</Chip>
                </div>
                <p className="flex-1 [overflow-wrap:anywhere]">{t.description}</p>
                {t.comments && <p className="text-[14px] text-muted [overflow-wrap:anywhere]">{t.comments}</p>}
                <div className="flex items-end justify-between gap-2">
                  <div className="min-w-0 space-y-1 text-[14px] text-muted">
                    <Chip tone={PRIORITY_TONE[t.priority]}>{t.priority}</Chip>
                    <div className="truncate">{t.assignedTo ? `With ${t.assignedTo}` : 'Not assigned'}</div>
                    <div>Reported {showDate(t.dateReported)}</div>
                  </div>
                  <div className="-mr-2 -mb-2 flex">
                    <IconButton edits icon={Pencil} label={`Edit the ticket for ${t.roomNo}`} onClick={() => setEditing(t)} />
                    {canDelete && <IconButton edits icon={Trash2} label={`Delete the ticket for ${t.roomNo}`} onClick={() => setDeleting(t)} />}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        );
      }}</Loaded>
      {editing && <TicketDialog ticket={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <Confirm title="Delete this ticket?" action="Delete" look="danger" onClose={() => setDeleting(null)} onConfirm={async () => {
          await api('DELETE', `/api/maintenance/${deleting.id}`);
          refresh();
          toast('The ticket is deleted');
        }}>Room {deleting.roomNo}: {deleting.description}</Confirm>
      )}
    </>
  );
}

function TicketDialog({ ticket, onClose }: { ticket?: Ticket; onClose: () => void }) {
  const rooms = useApi<RoomWithCounts[]>('/api/rooms').data ?? [];
  const settings = useApi<Settings>('/api/settings').data;
  const who = useWho();
  const [form, setForm] = useState(() => ticket ?? {
    roomNo: '', category: '', description: '', priority: 'Medium', status: 'Reported', reportedBy: '', assignedTo: '', startDate: '', endDate: '', comments: '',
  });
  const set = (patch: object) => setForm(f => ({ ...f, ...patch }));
  const { busy, error, run } = useAction();
  // Keep an old choice in the list even after it left Settings
  const withOld = (list: string[], old: string) => (old && !list.includes(old) ? [old, ...list] : list);
  const categories = withOld(settings?.maintCategories ?? [], form.category);

  return (
    <Dialog title={ticket ? 'Edit ticket' : 'New ticket'} width={620} onClose={onClose}
      onSubmit={() => run(async () => {
        const body = { ...form, category: form.category || categories[0] };
        await (ticket ? api('PUT', `/api/maintenance/${ticket.id}`, body) : api('POST', '/api/maintenance', body));
        refresh();
        toast(ticket ? 'The ticket is updated' : 'The ticket is added');
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy}>Save ticket</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <RoomPicker repairs rooms={rooms} value={form.roomNo} onChange={roomNo => set({ roomNo })} />
        <SelectField label="Kind" value={form.category || categories[0]} options={categories} onChange={v => set({ category: v })} />
        <TextArea label="What’s wrong?" wide required maxLength={500} value={form.description} onChange={e => set({ description: e.target.value })} />
        <SelectField label="Priority" options={PRIORITIES} value={form.priority} onChange={v => set({ priority: v })} hint="High and Critical mark the room" />
        <SelectField label="Status" options={TICKET_STATUSES} value={form.status} onChange={v => set({ status: v })} />
        <TextField label="Reported by" maxLength={100} value={ticket && form.reportedBy === ticket.reportedBy ? who(form.reportedBy) : form.reportedBy} onChange={e => set({ reportedBy: e.target.value })} hint={ticket ? undefined : 'Your name if left empty'} />
        <TextField label="Assigned to" maxLength={100} value={form.assignedTo} onChange={e => set({ assignedTo: e.target.value })} />
        <DateField label="Work started" value={form.startDate} onChange={v => set({ startDate: v })} />
        <DateField label="Work finished" min={form.startDate} value={form.endDate} onChange={v => set({ endDate: v })} />
        <TextArea label="Comments" wide rows={2} maxLength={1000} value={form.comments} onChange={e => set({ comments: e.target.value })} />
      </div>
    </Dialog>
  );
}
