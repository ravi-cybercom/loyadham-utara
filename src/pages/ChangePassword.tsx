import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { t } from '../i18n';
import type { Me } from '../../shared/types';
import SignInFrame from '../components/SignInFrame';
import { toast } from '../components/toast';
import { Button, Notice, TextField, useAction } from '../components/ui';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { firstPage } from '../nav';

export default function ChangePassword() {
  const { user, signIn, signOut } = useSession();
  const navigate = useNavigate();
  const [form, setForm] = useState({ oldPassword: '', newPassword: '', again: '' });
  const { busy, error, setError, run } = useAction();
  const forced = user?.forceChangePw;
  useEffect(() => { document.title = t('Change password · Loyadham Utara'); }, []);

  return (
    <SignInFrame title={forced ? 'Choose your own password' : 'Change password'}>
      {forced && <p className="mb-4 text-muted">You signed in with a password someone gave you. Please set one only you know.</p>}
      {error && <Notice tone="red">{error}</Notice>}
      <form className="space-y-4" onSubmit={e => {
        e.preventDefault();
        if (form.newPassword !== form.again) return setError('The two new passwords are not the same');
        void run(async () => {
          const r = await api<Me & { token: string }>('POST', '/api/auth/change-password', form);
          signIn(r.token, r);
          toast('Your password is changed');
          navigate(firstPage(useSession.getState().user!), { replace: true });
        });
      }}>
        <input type="email" name="email" autoComplete="username" value={user?.email ?? ''} readOnly hidden />
        <TextField label="Present password" type="password" autoComplete="current-password" required value={form.oldPassword} onChange={e => setForm(f => ({ ...f, oldPassword: e.target.value }))} />
        <TextField label="New password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} hint="At least 8 characters" value={form.newPassword} onChange={e => setForm(f => ({ ...f, newPassword: e.target.value }))} />
        <TextField label="New password again" type="password" autoComplete="new-password" required value={form.again} onChange={e => setForm(f => ({ ...f, again: e.target.value }))} />
        <Button look="main" type="submit" busy={busy} className="w-full">Save password</Button>
        <Button className="w-full" onClick={() => (forced ? signOut() : navigate(-1))}>{forced ? 'Sign out' : 'Go back'}</Button>
      </form>
    </SignInFrame>
  );
}
