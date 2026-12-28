import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Menu, Moon, RefreshCw, RotateCcw, Sun } from 'lucide-react';
import { refreshMe, TEST_MODE } from '../lib/api';
import { useChanges } from '../lib/changes';
import { refresh, useApi } from '../lib/data';
import { useCan, useEvent, useSession } from '../lib/session';
import { useTheme } from '../lib/theme';
import { pagesFor, type NavItem } from '../nav';
import type { Requests, Ticket } from '../../shared/types';
import { ROUTES } from '../../shared/access';
import { showDate } from '../../shared/dates';
import { isOver } from '../../shared/rules';
import { AccountMenu } from './account';
import { Mark, Toran } from './art';
import { EventSwitcher } from './events';
import { Button, Confirm, Dialog, IconButton, Notice } from './ui';
import { toast } from './toast';

/** What waits on a page: its number, and what a screen reader says for it */
type Waiting = Record<string, { n: number; say: string }>;

function Badge({ of, className = 'ml-auto px-2 text-[13px]' }: { of?: Waiting[string]; className?: string }) {
  if (!of?.n) return null;
  return <span className={`rounded-full font-semibold ${className}`} style={{ background: 'var(--red-soft)', color: 'var(--red)' }}><span aria-hidden>{of.n}</span><span className="sr-only">{of.say}</span></span>;
}

function NavLinks({ items, waiting, roomy, small, onPick }: { items: NavItem[]; waiting: Waiting; roomy?: boolean; /** icons alone */ small?: boolean; onPick?: () => void }) {
  const groups = [...new Set(items.map(i => i.group))];
  return groups.map(group => (
    <div key={group} className={small ? 'border-line py-2 not-first:border-t' : 'mb-3'}>
      {!small && <div className="px-3 pb-0.5 text-[12px] font-semibold text-muted">{group}</div>}
      {items.filter(i => i.group === group).map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} end onClick={onPick} title={small ? label : undefined} className={({ isActive }) =>
          `relative flex items-center gap-3 rounded-[10px] px-3 text-[15px] ${small ? 'justify-center' : ''} ${roomy ? 'min-h-11' : small ? 'min-h-10' : 'min-h-9'} ${isActive ? 'bg-accent-soft font-semibold text-accent' : 'hover:bg-sunken'}`}>
          <Icon size={20} className="flex-none" aria-hidden /><span className={small ? 'sr-only' : ''}>{label}</span>
          <Badge of={waiting[to]} className={small ? 'absolute top-0.5 right-1 min-w-4.5 px-1 text-center text-[11px] leading-4.5' : undefined} />
        </NavLink>
      ))}
    </div>
  ));
}

const SMALL = 'utara-menu-small';

/** Whether the side menu shows its icons alone, remembered in this browser */
function useSmallMenu() {
  const [small, setSmall] = useState(() => {
    try { return localStorage.getItem(SMALL) === '1'; } catch { return false; }
  });
  return [small, () => {
    setSmall(!small);
    try { localStorage.setItem(SMALL, small ? '0' : '1'); } catch { /* storage is blocked */ }
  }] as const;
}

export default function Layout() {
  const user = useSession(s => s.user);
  const [menu, setMenu] = useState(false);
  const [small, fold] = useSmallMenu();
  const { dark, setTheme } = useTheme();
  const [resetting, setResetting] = useState(false);
  const [spin, setSpin] = useState(false);
  const { pathname } = useLocation();
  useChanges();
  const main = useRef<HTMLElement>(null);
  const event = useEvent();
  const tickets = useApi<Ticket[]>(useCan(ROUTES['GET /api/maintenance']) && event ? '/api/maintenance' : null);
  const requests = useApi<Requests>(useCan(ROUTES['GET /api/requests']) && event ? '/api/requests' : null);
  const [open, asked] = [tickets.data?.filter(t => t.status !== 'Completed').length ?? 0, requests.data?.requests.filter(r => r.status === 'New').length ?? 0];
  const waiting: Waiting = { '/services': { n: open, say: `${open} open` }, '/requests': { n: asked, say: `${asked} new` } };

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  if (!user) return null;
  const items = event ? pagesFor(user) : pagesFor(user).filter(i => i.to === '/events');
  const tabs = items.slice(0, 4);
  // What waits on the pages behind More
  const behind = items.slice(4).reduce((n, i) => n + (waiting[i.to]?.n ?? 0), 0);
  return (
    <div className={`lg:grid print:block ${small ? 'lg:grid-cols-[72px_minmax(0,1fr)]' : 'lg:grid-cols-[248px_minmax(0,1fr)]'}`}>
      <a href="#main" onClick={e => { e.preventDefault(); main.current?.focus(); }}
        className="btn btn-main no-print fixed top-2 left-2 z-50 -translate-y-20 focus:translate-y-0">Skip to the page</a>

      {/* Fixed, on layers of its own: the page scrolling past must not draw it again, which made its icons
          tremble on screens set to 125% or 150% */}
      <aside className={`no-print fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-card will-change-transform lg:flex ${small ? 'w-[72px]' : 'w-[248px]'}`}>
        <Toran className="flex-none opacity-90" />
        <div className={`flex flex-none items-center gap-3 pt-2 pb-3 ${small ? 'justify-center' : 'px-5'}`}>
          <Mark size={36} />
          <div className={small ? 'sr-only' : 'leading-tight'}>
            <div className="font-semibold">Loyadham Utara</div>
            <div lang="gu" className="text-[14px] text-muted">લોયાધામ મહોત્સવ</div>
          </div>
        </div>
        <nav aria-label="Pages" className={`min-h-0 flex-1 overflow-y-auto overscroll-contain bg-card px-3 pb-3 will-change-scroll ${small ? '[scrollbar-width:none]' : ''}`}><NavLinks items={items} waiting={waiting} small={small} /></nav>
        {/* Half on the menu and half on the page */}
        <button onClick={fold} aria-label={small ? 'Show the whole menu' : 'Make the menu small'} title={small ? 'Show the whole menu' : 'Make the menu small'}
          className="absolute top-12 -right-3.5 grid size-7 place-items-center rounded-full border border-line-strong bg-card text-muted shadow-sm hover:border-accent hover:text-accent">
          {small ? <ChevronRight size={16} aria-hidden /> : <ChevronLeft size={16} aria-hidden />}
        </button>
      </aside>

      <div className="min-w-0 lg:col-start-2">
        <header className="no-print sticky top-0 z-20 border-b border-line bg-page/85 backdrop-blur-xl">
          <div className={`mx-auto flex h-16 items-center gap-3 px-4 md:px-8 ${small ? '' : 'max-w-[1400px]'}`}>
            {event ? <EventSwitcher /> : <span className="flex-none lg:hidden"><Mark size={32} /></span>}
            <div className="ml-auto flex flex-none items-center">
              {TEST_MODE && <span className="mr-3 hidden text-[14px] text-muted xl:block">Test data, kept in this browser only</span>}
              {TEST_MODE && <Button small icon={RotateCcw} onClick={() => setResetting(true)}><span className="max-sm:sr-only">Fresh data</span></Button>}
              <IconButton icon={dark ? Sun : Moon} label={dark ? 'Change to light' : 'Change to dark'} onClick={() => setTheme(dark ? 'light' : 'dark')} />
              <IconButton icon={() => <RefreshCw size={19} aria-hidden className={spin ? 'animate-spin' : ''} />} label="Load again" onClick={() => {
                refresh();
                void refreshMe();
                setSpin(true);
                setTimeout(() => setSpin(false), 700);
              }} />
              <AccountMenu />
            </div>
          </div>
        </header>
        <main ref={main} id="main" tabIndex={-1} className={`mx-auto px-4 pt-6 pb-28 outline-none md:px-8 lg:pb-12 print:p-0 ${small ? '' : 'max-w-[1400px]'}`}>
          {event && isOver(event) && (
            <div className="no-print mb-5"><Notice tone="amber">This event ended on {showDate(event.endDate)}, so you can only look at it. {user?.role === 'Owner' ? <>To change something, move its last day in <Link className="link" to="/events">Events</Link>.</> : 'An Owner can move its last day in Events.'}</Notice></div>
          )}
          <Outlet />
        </main>
      </div>

      <nav aria-label="Main pages" className="no-print fixed inset-x-0 bottom-0 z-30 grid auto-cols-fr grid-flow-col border-t border-line bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        {tabs.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end className={({ isActive }) => `flex min-h-15 flex-col items-center justify-center gap-0.5 text-[12px] ${isActive ? 'font-semibold text-accent' : 'text-muted'}`}>
            <span className="relative"><Icon size={21} aria-hidden /><Badge of={waiting[to]} className="absolute -top-1.5 left-3.5 min-w-4.5 px-1 text-center text-[11px] leading-4.5" /></span>{label}
          </NavLink>
        ))}
        <button onClick={() => setMenu(true)} className="flex min-h-15 flex-col items-center justify-center gap-0.5 text-[12px] text-muted">
          <span className="relative"><Menu size={21} aria-hidden /><Badge of={{ n: behind, say: `${behind} waiting` }} className="absolute -top-1.5 left-3.5 min-w-4.5 px-1 text-center text-[11px] leading-4.5" /></span>More
        </button>
      </nav>

      {menu && (
        <Dialog title="All pages" onClose={() => setMenu(false)}>
          <nav aria-label="All pages"><NavLinks items={items} waiting={waiting} roomy onPick={() => setMenu(false)} /></nav>
        </Dialog>
      )}
      {resetting && (
        <Confirm title="Start again with fresh data?" action="Fresh data" onClose={() => setResetting(false)} onConfirm={async () => {
          (await import('../lib/demo')).resetDemo();
          await refreshMe();
          refresh();
          toast('Fresh test data is ready');
        }}>
          Everything you entered in this browser is replaced with new test data.
        </Confirm>
      )}
    </div>
  );
}

