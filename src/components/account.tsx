// Who is signed in, at the top right of every page.
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, LogOut } from 'lucide-react';
import { TEST_MODE } from '../lib/api';
import { useSession } from '../lib/session';
import { Drop, leaving } from './fields';
import { useMenu } from './menu';

export function AccountMenu() {
  const { user, signOut } = useSession();
  const navigate = useNavigate();
  const { open, setOpen, button, menu, close, keys } = useMenu();
  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open, menu]);
  if (!user) return null;

  const letter = <span className="grid size-9 flex-none place-items-center rounded-full bg-accent-soft font-semibold text-accent" aria-hidden>{[...user.name][0]?.toUpperCase()}</span>;
  return (
    <div className="flex-none" onBlur={leaving(() => setOpen(false))} onKeyDown={keys}>
      <button ref={button} className="grid size-11 place-items-center rounded-full hover:bg-sunken" aria-haspopup="menu" aria-expanded={open} aria-label="Your account" title={user.name}
        onClick={e => { e.currentTarget.focus(); setOpen(o => !o); }}>{letter}</button>
      {open && (
        <Drop anchor={button} end className="w-[270px] !p-0">
          <div className="flex items-center gap-3 border-b border-line p-3.5">
            {letter}
            <div className="min-w-0 leading-tight">
              <div className="truncate font-semibold">{user.name}</div>
              <div className="truncate text-[13px] text-muted">{user.role}</div>
            </div>
          </div>
          <div ref={menu} role="menu" aria-label="Your account" className="p-1.5">
            {!TEST_MODE && <Link to="/change-password" role="menuitem" tabIndex={-1} className="event-item !min-h-11 px-3" onClick={() => close(false)}><KeyRound size={18} className="flex-none text-muted" aria-hidden />Change password</Link>}
            <button role="menuitem" tabIndex={-1} className="event-item !min-h-11 px-3" onClick={() => { signOut(); navigate('/login'); }}><LogOut size={18} className="flex-none text-muted" aria-hidden />{TEST_MODE ? 'Switch test user' : 'Sign out'}</button>
          </div>
        </Drop>
      )}
    </div>
  );
}
