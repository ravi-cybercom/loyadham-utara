import { useState } from 'react';
import { Contact, Mail, Pencil, Phone, Plus, Trash2 } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { today } from '../../shared/dates';
import { DEPARTMENTS } from '../../shared/rules';
import type { StaffMember } from '../../shared/types';
import { DateField, Filter, SearchBox, SelectField } from '../components/fields';
import { ExportButton } from '../components/excel';
import { toast } from '../components/toast';
import { Button, Chip, Confirm, Dialog, Empty, IconButton, Loaded, Notice, PageHead, PhoneField, TextField, useAction } from '../components/ui';
import { api } from '../lib/api';
import { refresh, useApi } from '../lib/data';
import { staffSheet } from '../lib/excel';
import { useCan } from '../lib/session';

const TONE = { Active: 'green', 'On Leave': 'amber', 'Off Duty': 'grey' } as const;

export default function Staff() {
  const state = useApi<StaffMember[]>('/api/staff');
  const canEdit = useCan(ROUTES['POST /api/staff']);
  const [q, setQ] = useState('');
  const [department, setDepartment] = useState('');
  const [editing, setEditing] = useState<StaffMember | 'new' | null>(null);
  const [deleting, setDeleting] = useState<StaffMember | null>(null);

  return (
    <>
      <PageHead title="Staff" note="Who to call. Sign-ins for this site are on the Users page.">
        {!!state.data?.length && <ExportButton name="staff" sheets={() => [staffSheet(state.data!)]} />}
        {canEdit && <Button edits look="main" icon={Plus} onClick={() => setEditing('new')}>Add person</Button>}
      </PageHead>
      <div className="mb-4 grid grid-cols-2 gap-2 sm:flex">
        <SearchBox label="Name or job" className="sm:w-64" value={q} onChange={setQ} />
        <Filter all="All departments" value={department} options={DEPARTMENTS} onChange={setDepartment} />
      </div>
      <Loaded state={state}>{staff => {
        const list = staff.filter(s => (!department || s.department === department) && `${s.name} ${s.role}`.toLowerCase().includes(q.trim().toLowerCase()));
        if (!list.length) return <div className="card"><Empty icon={Contact} title={staff.length ? 'No one matches' : 'No staff yet'} /></div>;
        return (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.map(s => (
              <li key={s.id} className="card flex flex-col gap-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><div className="text-[19px] font-semibold tracking-tight">{s.name}</div><div className="text-[14px] text-muted">{[s.role, s.department].filter(Boolean).join(', ')}</div></div>
                  <Chip tone={TONE[s.status]}>{s.status === 'On Leave' ? 'On leave' : s.status === 'Off Duty' ? 'Off duty' : 'Active'}</Chip>
                </div>
                <div className="text-[14px] text-muted">{s.shift} shift</div>
                <div className="mt-auto flex items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    {s.phone && <a className="btn btn-quiet btn-small" href={`tel:${s.phone.replace(/[^\d+]/g, '')}`}><Phone size={15} aria-hidden />{s.phone}</a>}
                    {s.email && <a className="btn btn-quiet btn-small" href={`mailto:${s.email}`}><Mail size={15} aria-hidden />Email</a>}
                  </div>
                  {canEdit && <div className="-mr-2 flex">
                    <IconButton edits icon={Pencil} label={`Edit ${s.name}`} onClick={() => setEditing(s)} />
                    <IconButton edits icon={Trash2} label={`Remove ${s.name}`} onClick={() => setDeleting(s)} />
                  </div>}
                </div>
              </li>
            ))}
          </ul>
        );
      }}</Loaded>
      {editing && <StaffDialog member={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <Confirm title={`Remove ${deleting.name}?`} action="Remove" look="danger" onClose={() => setDeleting(null)} onConfirm={async () => {
          await api('DELETE', `/api/staff/${deleting.id}`);
          refresh();
          toast(`${deleting.name} is removed`);
        }}>This removes them from the staff list only. Their sign-in, if they have one, stays until you delete it on Users.</Confirm>
      )}
    </>
  );
}

function StaffDialog({ member, onClose }: { member?: StaffMember; onClose: () => void }) {
  const [form, setForm] = useState(() => member ?? { name: '', role: '', department: 'Front Office', email: '', phone: '', shift: 'Morning', status: 'Active', joinDate: today() });
  const set = (patch: object) => setForm(f => ({ ...f, ...patch }));
  const { busy, error, run } = useAction();
  const departments = DEPARTMENTS.includes(form.department) ? DEPARTMENTS : [form.department, ...DEPARTMENTS];
  return (
    <Dialog title={member ? `Edit ${member.name}` : 'Add a person'} onClose={onClose}
      onSubmit={() => run(async () => {
        await (member ? api('PUT', `/api/staff/${member.id}`, form) : api('POST', '/api/staff', form));
        refresh();
        toast(`${form.name} is ${member ? 'updated' : 'added'}`);
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy}>Save</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <TextField label="Name" wide required maxLength={100} value={form.name} onChange={e => set({ name: e.target.value })} />
        <TextField label="Job" maxLength={100} value={form.role} onChange={e => set({ role: e.target.value })} />
        <SelectField label="Department" options={departments} value={form.department} onChange={v => set({ department: v })} />
        <PhoneField value={form.phone} onChange={phone => set({ phone })} />
        <TextField label="Email" type="email" value={form.email} onChange={e => set({ email: e.target.value })} />
        <SelectField label="Shift" options={['Morning', 'Evening', 'Night']} value={form.shift} onChange={v => set({ shift: v })} />
        <SelectField label="Status" options={['Active', { value: 'On Leave', label: 'On leave' }, { value: 'Off Duty', label: 'Off duty' }]} value={form.status} onChange={v => set({ status: v })} />
        <DateField label="Joined on" value={form.joinDate} onChange={v => set({ joinDate: v })} />
      </div>
    </Dialog>
  );
}
