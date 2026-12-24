import { useState } from 'react';
import { Check, Pencil, Plus, UserMinus } from 'lucide-react';
import { permissionSet, PERMISSIONS } from '../../shared/access';
import { showDays } from '../../shared/dates';
import type { Account, Role } from '../../shared/types';
import { DateTile } from '../components/events';
import { SelectField } from '../components/fields';
import { toast } from '../components/toast';
import { Button, Chip, Dialog, IconButton, Loaded, Notice, PageHead, Switch, TextField, useAction, type Tone } from '../components/ui';
import { api, refreshMe, TEST_MODE } from '../lib/api';
import { refresh, useApi } from '../lib/data';
import { useEvent, useSession } from '../lib/session';

const TONE: Record<Role, Tone> = { Owner: 'accent', Editor: 'blue', Viewer: 'grey' };
const ABOUT = {
  Editor: 'Can use the pages below, change rooms and staff, and edit or delete bookings',
  Viewer: 'Can use the pages below, but can’t change rooms, staff or past bookings',
};

const placeIn = (a: Account, event: string) => (a.owner
  ? { role: 'Owner' as Role, permissions: permissionSet('all') }
  : a.events.find(e => e.id === event));

export default function Users() {
  const myId = useSession(s => s.user)!.id;
  const event = useEvent()!;
  const state = useApi<Account[]>('/api/users');
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const [removing, setRemoving] = useState<Account | null>(null);

  return (
    <>
      <PageHead title="Users" note={`Who can open ${event.name}, and what they can do there`}>
        <Button look="main" icon={Plus} onClick={() => setEditing('new')}>Add user</Button>
      </PageHead>
      <Loaded state={state}>{accounts => {
        const here = accounts.filter(a => placeIn(a, event.id));
        const others = accounts.filter(a => !placeIn(a, event.id));
        return <>
          <div className="card overflow-hidden">
            <table className="table table-cards">
              <thead><tr><th>Name</th><th>Email</th><th>Role here</th><th>Can open</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {here.map(a => {
                  const place = placeIn(a, event.id)!;
                  const pages = PERMISSIONS.filter(p => place.permissions[p.key]);
                  const also = a.events.filter(e => e.id !== event.id).map(e => e.name);
                  return (
                    <tr key={a.id}>
                      <td className="lead"><div><div className="font-semibold">{a.name}{a.id === myId && <span className="font-normal text-muted"> (you)</span>}</div>
                        {also.length > 0 && <div className="text-[13px] font-normal text-muted">Also in {also.join(', ')}</div>}
                        {a.forceChangePw && <div className="text-[13px] font-normal text-muted">Sets a new password at the next sign-in</div>}</div></td>
                      <td data-label="Email">{a.email}</td>
                      <td data-label="Role here"><Chip tone={TONE[place.role]}>{place.role}</Chip></td>
                      <td data-label="Can open">{a.owner ? 'Every event' : pages.length === PERMISSIONS.length ? 'Every page' : pages.map(p => p.label).join(', ') || 'Settings only'}</td>
                      <td className="actions">
                        <IconButton icon={Pencil} label={`Edit ${a.name}`} onClick={() => setEditing(a)} />
                        {a.id !== myId && <IconButton icon={UserMinus} label={`Remove ${a.name}`} onClick={() => setRemoving(a)} />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {others.length > 0 && (
            <section className="mt-6">
              <h2 className="text-[21px]">Not in this event <span className="font-normal text-muted">{others.length}</span></h2>
              <p className="mt-1 mb-3 text-muted">They have a sign-in, but can’t see this event</p>
              <ul className="card divide-y divide-line">
                {others.map(a => (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                    <div className="min-w-0 flex-1 basis-48">
                      <div className="font-semibold">{a.name}</div>
                      <div className="text-[14px] text-muted [overflow-wrap:anywhere]">{a.email}{a.events.length > 0 && `, in ${a.events.map(e => e.name).join(', ')}`}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button small onClick={() => setEditing(a)}>Add to this event<span className="sr-only">: {a.name}</span></Button>
                      <IconButton icon={UserMinus} label={`Delete ${a.name}’s sign-in`} onClick={() => setRemoving(a)} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {editing && <UserDialog account={editing === 'new' ? undefined : editing} event={event} self={editing !== 'new' && editing.id === myId} onClose={() => setEditing(null)} />}
        </>;
      }}</Loaded>
      {removing && <RemoveDialog account={removing} event={event} onClose={() => setRemoving(null)} />}
    </>
  );
}

type Place = Omit<Account['events'][number], 'name'>;

function UserDialog({ account, event, self, onClose }: { account?: Account; event: { id: string; name: string }; self: boolean; onClose: () => void }) {
  const events = useSession(s => s.events);
  const joining = !!account && !placeIn(account, event.id);
  const [form, setForm] = useState({ name: account?.name ?? '', email: account?.email ?? '', password: '', forceChangePw: account?.forceChangePw ?? true });
  const [owner, setOwner] = useState(account?.owner ?? false);
  const [places, setPlaces] = useState<Place[]>(() => {
    const now = account?.events ?? [];
    return account && !joining ? now : [...now, { id: event.id, role: 'Viewer', permissions: permissionSet(['occupancy', 'bookings']) }];
  });
  const set = (patch: Partial<typeof form>) => setForm(f => ({ ...f, ...patch }));
  const change = (id: string, patch: Partial<Place>) => setPlaces(list => list.map(p => (p.id === id ? { ...p, ...patch } : p)));
  const { busy, error, setError, run } = useAction();

  const save = () => {
    if (!owner && !places.length) return setError('Choose at least one event');
    void run(async () => {
      const body = { ...form, role: owner ? 'Owner' : 'Viewer', events: places.map(({ id, role, permissions }) => ({ id, role, permissions })) };
      const saved = await (account ? api<Account>('PUT', `/api/users/${account.id}`, body) : api<Account>('POST', '/api/users', body));
      if (self) await refreshMe();
      refresh();
      toast(`${saved.name} is ${account ? 'updated' : 'added'}`);
      onClose();
    });
  };

  return (
    <Dialog title={account ? `Edit ${account.name}` : 'Add a user'} width={620} onClose={onClose} onSubmit={save}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy}>Save user</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <div className="grid gap-x-3 gap-y-4 sm:grid-cols-2">
        <TextField label="Name" required maxLength={100} value={form.name} onChange={e => set({ name: e.target.value })} />
        <TextField label="Email" type="email" required readOnly={!!account} value={form.email} onChange={e => set({ email: e.target.value })} />
        <TextField label={account ? 'New password' : 'First password'} type="password" autoComplete="new-password" wide required={!account} minLength={8} maxLength={72}
          value={form.password} onChange={e => set({ password: e.target.value })}
          hint={TEST_MODE ? 'Test users don’t use it: you pick them on the sign-in page' : account ? 'Leave empty to keep the present one' : 'At least 8 characters. Tell it to them yourself.'} />
        {!self && <div className="col-span-full"><Switch label="Ask for a new password at the next sign-in" checked={form.forceChangePw} onChange={forceChangePw => set({ forceChangePw })} /></div>}
        {self
          ? <p className="col-span-full text-[14px] text-muted">You’re an Owner, so you have every event and page.</p>
          : <div className="col-span-full border-t border-line pt-4"><Switch label="Owner" hint="The admin: every event, every page, and adding events and users" checked={owner} onChange={setOwner} /></div>}
      </div>

      {!owner && (
        <fieldset className="mt-5 min-w-0">
          <legend className="text-[17px] font-semibold">Events they can open</legend>
          <p className="mt-0.5 mb-3 text-[14px] text-muted">Tick each event, then choose their role and pages in it</p>
          <ul className="space-y-2.5">
            {events.map(e => {
              const place = places.find(p => p.id === e.id);
              return (
                <li key={e.id} className={`rounded-[14px] border ${place ? 'border-(--accent)' : 'border-line'}`}>
                  <label className="flex min-h-15 cursor-pointer items-center gap-3 p-2.5 pr-4">
                    <DateTile date={e.startDate} on={!!place} />
                    <span className="min-w-0 flex-1 leading-snug">
                      <span className="block font-semibold [overflow-wrap:anywhere]">{e.name}</span>
                      <span className="block text-[13px] text-muted">{e.place}, {showDays(e.startDate, e.endDate)}</span>
                    </span>
                    <input type="checkbox" className="size-5 flex-none accent-(--accent-fill)" aria-label={e.name} checked={!!place}
                      onChange={x => setPlaces(list => (x.target.checked
                        ? [...list, { id: e.id, role: 'Viewer', permissions: permissionSet(['occupancy', 'bookings']) }]
                        : list.filter(p => p.id !== e.id)))} />
                  </label>
                  {place && (
                    <div role="group" aria-label={`Rights in ${e.name}`} className="space-y-3 border-t border-line p-4">
                      <SelectField label="Role" options={['Viewer', 'Editor']} value={place.role as 'Viewer' | 'Editor'} onChange={role => change(e.id, { role })} hint={ABOUT[place.role as 'Viewer' | 'Editor']} />
                      <div role="group" aria-label="Pages">
                        <div className="mb-1.5 text-[14px] font-semibold">Pages</div>
                        <div className="flex flex-wrap gap-2">
                          {PERMISSIONS.map(p => (
                            <button key={p.key} type="button" className="toggle-chip" aria-pressed={!!place.permissions[p.key]}
                              onClick={() => change(e.id, { permissions: { ...place.permissions, [p.key]: !place.permissions[p.key] } })}>
                              {place.permissions[p.key] && <Check size={15} aria-hidden />}{p.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}
    </Dialog>
  );
}

function RemoveDialog({ account, event, onClose }: { account: Account; event: { id: string; name: string }; onClose: () => void }) {
  const here = !account.owner && account.events.some(e => e.id === event.id);
  const [everywhere, setEverywhere] = useState(!here);
  const { busy, error, run } = useAction();
  return (
    <Dialog title={here ? `Remove ${account.name} from this event?` : `Delete ${account.name}’s sign-in?`} width={460} onClose={onClose}
      onSubmit={() => run(async () => {
        await api('DELETE', everywhere ? `/api/accounts/${account.id}` : `/api/users/${account.id}`);
        refresh();
        toast(everywhere ? `${account.name} can’t sign in any more` : `${account.name} is no longer in ${event.name}`);
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="danger" type="submit" busy={busy}>{everywhere ? 'Delete sign-in' : 'Remove'}</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <p>{everywhere ? 'They’re signed out at once and lose every event.' : `They can’t see ${event.name} any more, but keep their sign-in and any other events.`} The bookings they made stay.</p>
      {here && <div className="mt-4"><Switch label="Delete their sign-in too" checked={everywhere} onChange={setEverywhere} /></div>}
    </Dialog>
  );
}
