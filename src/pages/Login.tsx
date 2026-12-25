import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ChevronRight, Eye, EyeOff } from 'lucide-react';
import { t } from '../i18n';
import { PERMISSIONS } from '../../shared/access';
import type { Me } from '../../shared/types';
import SignInFrame from '../components/SignInFrame';
import { Button, Field, Notice, TextField, useAction } from '../components/ui';
import { api, TEST_MODE } from '../lib/api';
import { useSession } from '../lib/session';
import { firstPage } from '../nav';

export default function Login() {
  const { token, user } = useSession();
  const from = (useLocation().state as { from?: string } | null)?.from;
  useEffect(() => { document.title = t('Sign in · Loyadham Utara'); }, []);
  if (token && user) return <Navigate to={from ?? firstPage(user)} replace />;
  return TEST_MODE ? <PickUser /> : <SignIn />;
}

function SignIn() {
  const signIn = useSession(s => s.signIn);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <SignInFrame title="Sign in">
      {error && <Notice tone="red">{error}</Notice>}
      <form className="space-y-4" onSubmit={e => {
        e.preventDefault();
        void run(async () => {
          const r = await api<Me & { token: string }>('POST', '/api/auth/login', { email, password });
          signIn(r.token, r);
        });
      }}>
        <TextField label="Email" type="email" name="email" autoComplete="username" required autoFocus value={email} onChange={e => setEmail(e.target.value)} />
        <Field label="Password">{id => (
          <div className="relative">
            <input id={id} className="input !pr-12" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
            <button type="button" className="icon-btn absolute top-0 right-0" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow(s => !s)}>
              {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
            </button>
          </div>
        )}</Field>
        <Button look="main" type="submit" busy={busy} className="w-full">Sign in</Button>
      </form>
      <p className="mt-6 text-[14px] text-muted">No account, or forgot your password? Ask the Owner to set one for you.</p>
    </SignInFrame>
  );
}

interface TestUser { id: string; name: string; me: Me }

/** The test version has no passwords: choose who to be. */
function PickUser() {
  const signIn = useSession(s => s.signIn);
  const [users, setUsers] = useState<TestUser[]>([]);
  const [token, setToken] = useState<(id: string) => string>();
  useEffect(() => {
    void import('../lib/demo').then(d => { setUsers(d.demoUsers()); setToken(() => d.demoToken); });
  }, []);
  return (
    <SignInFrame title="Choose a test user">
      <p className="mb-4 text-muted">Everything here is made-up data. What you change stays in this browser only.</p>
      <ul className="space-y-2">
        {users.map(u => (
          <li key={u.id}>
            <button className="card flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-sunken active:scale-[.98]" onClick={() => token && signIn(token(u.id), u.me)}>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{u.name}</span>
                <span className="block text-[14px] text-muted">{about(u.me)}</span>
              </span>
              <ChevronRight size={18} className="flex-none text-muted" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </SignInFrame>
  );
}

function about({ user, events }: Me) {
  if (user.role === 'Owner') return 'The admin: every event';
  if (events.length > 1) return `${events.length} events, with a role in each`;
  const [e] = events;
  if (!e) return 'Not in an event yet';
  const on = PERMISSIONS.filter(p => e.permissions[p.key]).map(p => p.label.toLowerCase());
  return `${e.role} in ${e.name}: ${on.length === PERMISSIONS.length ? 'every page' : on.join(', ') || 'settings only'}`;
}
