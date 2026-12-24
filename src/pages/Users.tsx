import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { permissionSet, PERMISSIONS, ROLES } from '../../shared/access';
import type { Role, User } from '../../shared/types';
import { toast } from '../components/toast';
import { Button, Chip, Confirm, Dialog, IconButton, Loaded, Notice, PageHead, SelectField, Switch, TextField, useAction, type Tone } from '../components/ui';
import { api, TEST_MODE } from '../lib/api';
import { refresh, useApi } from '../lib/data';
import { useSession } from '../lib/session';

const TONE: Record<Role, Tone> = { Owner: 'accent', Editor: 'blue', Viewer: 'grey' };
const ABOUT: Record<Role, string> = {
  Owner: 'Can do everything, including users.',
  Editor: 'Can use the pages ticked below, change rooms and staff, and edit or delete bookings.',
  Viewer: 'Can use the pages ticked below, but can’t edit rooms or past bookings.',
};

export default function Users() {
  const me = useSession(s => s.user)!;
  const state = useApi<User[]>('/api/users');
  const [editing, setEditing] = useState<User | 'new' | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);

  return (
    <>
      <PageHead title="Users" note="Who can sign in, and what they can open">
        <Button look="main" icon={Plus} onClick={() => setEditing('new')}>Add user</Button>
      </PageHead>
      <Loaded state={state}>{users => (
        <div className="card overflow-hidden">
          <table className="table table-cards">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Can open</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {users.map(u => {
                const pages = PERMISSIONS.filter(p => u.permissions[p.key]);
                return (
                  <tr key={u.id}>
                    <td className="lead"><div><div className="font-semibold">{u.name}{u.id === me.id && <span className="font-normal text-muted"> (you)</span>}</div>
                      {u.forceChangePw && <div className="text-[13px] font-normal text-muted">Sets a new password at the next sign-in</div>}</div></td>
                    <td data-label="Email">{u.email}</td>
                    <td data-label="Role"><Chip tone={TONE[u.role]}>{u.role}</Chip></td>
                    <td data-label="Can open">{pages.length === PERMISSIONS.length ? 'Everything' : pages.map(p => p.label).join(', ') || 'Settings only'}</td>
                    <td className="actions">
                      <IconButton icon={Pencil} label={`Edit ${u.name}`} onClick={() => setEditing(u)} />
                      {u.id !== me.id && <IconButton icon={Trash2} label={`Delete ${u.name}`} onClick={() => setDeleting(u)} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}</Loaded>
      {editing && <UserDialog user={editing === 'new' ? undefined : editing} self={editing !== 'new' && editing.id === me.id} onClose={() => setEditing(null)} />}
      {deleting && (
        <Confirm title={`Delete ${deleting.name}?`} action="Delete user" look="danger" onClose={() => setDeleting(null)} onConfirm={async () => {
          await api('DELETE', `/api/users/${deleting.id}`);
          refresh();
          toast(`${deleting.name} can’t sign in any more`);
        }}>They’re signed out at once. The bookings they made stay.</Confirm>
      )}
    </>
  );
}

function UserDialog({ user, self, onClose }: { user?: User; self: boolean; onClose: () => void }) {
  const setUser = useSession(s => s.setUser);
  const [form, setForm] = useState({
    name: user?.name ?? '', email: user?.email ?? '', password: '', role: user?.role ?? ('Viewer' as Role),
    permissions: user?.permissions ?? permissionSet(['occupancy', 'bookings']), forceChangePw: user?.forceChangePw ?? true,
  });
  const set = (patch: Partial<typeof form>) => setForm(f => ({ ...f, ...patch }));
  const { busy, error, run } = useAction();
  const owner = form.role === 'Owner';

  return (
    <Dialog title={user ? `Edit ${user.name}` : 'Add a user'} width={580} onClose={onClose}
      onSubmit={() => run(async () => {
        const saved = await (user ? api<User>('PUT', `/api/users/${user.id}`, form) : api<User>('POST', '/api/users', form));
        if (self) setUser(saved);
        refresh();
        toast(`${saved.name} is ${user ? 'updated' : 'added'}`);
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy}>Save user</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <div className="grid gap-x-3 gap-y-4 sm:grid-cols-2">
        <TextField label="Name" required maxLength={100} value={form.name} onChange={e => set({ name: e.target.value })} />
        <TextField label="Email" type="email" required readOnly={!!user} value={form.email} onChange={e => set({ email: e.target.value })} />
        <TextField label={user ? 'New password' : 'First password'} type="password" autoComplete="new-password" wide required={!user} minLength={8} maxLength={72}
          value={form.password} onChange={e => set({ password: e.target.value })}
          hint={TEST_MODE ? 'Test users don’t use it: you pick them on the sign-in page' : user ? 'Leave empty to keep the present one' : 'At least 8 characters. Tell it to them yourself.'} />
        <SelectField label="Role" wide options={ROLES} value={form.role} disabled={self} onChange={e => set({ role: e.target.value as Role })} hint={ABOUT[form.role]} />
        {!owner && (
          <fieldset className="col-span-full min-w-0">
            <legend className="mb-2 text-[14px] font-semibold">Pages they can open</legend>
            <div className="flex flex-wrap gap-2">
              {PERMISSIONS.map(p => (
                <button key={p.key} type="button" className="toggle-chip" aria-pressed={form.permissions[p.key]}
                  onClick={() => set({ permissions: { ...form.permissions, [p.key]: !form.permissions[p.key] } })}>{p.label}</button>
              ))}
            </div>
          </fieldset>
        )}
        {!self && <div className="col-span-full"><Switch label="Ask for a new password at the next sign-in" checked={form.forceChangePw} onChange={forceChangePw => set({ forceChangePw })} /></div>}
      </div>
    </Dialog>
  );
}
