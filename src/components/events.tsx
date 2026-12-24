// Showing and switching events.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Check, ChevronDown, MapPin, Settings2 } from 'lucide-react';
import { can } from '../../shared/access';
import { showDays, showDay } from '../../shared/dates';
import { eventState, sortEvents, type EventState } from '../../shared/rules';
import type { EventInfo } from '../../shared/types';
import { useEvent, useSession } from '../lib/session';
import { NAV } from '../nav';
import { Drop, leaving } from './fields';
import { toast } from './toast';
import { Chip, type Tone } from './ui';

export const STATES: Record<EventState, { label: string; group: string; tone: Tone }> = {
  current: { label: 'Now', group: 'Running now', tone: 'green' },
  upcoming: { label: 'Upcoming', group: 'Upcoming', tone: 'blue' },
  past: { label: 'Past', group: 'Past', tone: 'grey' },
};

export const StateChip = ({ event }: { event: EventInfo }) => {
  const state = STATES[eventState(event)];
  return <Chip tone={state.tone}>{state.label}</Chip>;
};

/** The first day, like a page of a calendar. */
export function DateTile({ date, on, small }: { date: string; on?: boolean; small?: boolean }) {
  const [day, month] = showDay(date).split(' ');
  return (
    <span aria-hidden className={`grid flex-none content-center text-center leading-none ${small ? 'size-9 rounded-[9px]' : 'size-11 rounded-[11px]'} ${on ? 'bg-(--accent-fill) text-white' : 'bg-accent-soft text-accent'}`}>
      <span className={`font-bold ${small ? 'text-[14px]' : 'text-[17px]'}`}>{day}</span>
      <span className={`mt-0.5 font-semibold ${small ? 'text-[10px]' : 'text-[11px]'}`}>{month}</span>
    </span>
  );
}

/** The open event at the top of every page. With two or more, a press shows the others. */
export function EventSwitcher() {
  const event = useEvent();
  const { events, openEvent, user } = useSession();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [open]);
  if (!event) return null;

  const name = <>
    <DateTile date={event.startDate} small on />
    <span className="min-w-0 text-left leading-tight">
      <span className="block truncate text-[15px] font-semibold">{event.name}</span>
      <span className="block truncate text-[13px] text-muted">{event.place}<span className="max-sm:hidden">, {showDays(event.startDate, event.endDate)}</span></span>
    </span>
  </>;
  if (events.length < 2) return <div className="flex min-w-0 items-center gap-2.5">{name}</div>;

  const close = (back = true) => { setOpen(false); if (back) button.current?.focus(); };
  const keys = (e: KeyboardEvent) => {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    const items = [...menu.current!.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    items[Math.max(0, Math.min(items.length - 1, to))].focus();
  };
  const groups = (['current', 'upcoming', 'past'] as const).map(key => ({ key, list: sortEvents(events).filter(e => eventState(e) === key) })).filter(g => g.list.length);
  const eventsPage = NAV.find(n => n.to === '/events')!;

  return (
    <div className="min-w-0" onBlur={leaving(() => setOpen(false))} onKeyDown={keys}>
      <button ref={button} className="event-button" aria-haspopup="menu" aria-expanded={open}
        onClick={e => { e.currentTarget.focus(); setOpen(o => !o); }}>
        {name}<span className="sr-only">Change event</span>
        <ChevronDown size={17} className={`ml-1 flex-none text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <Drop anchor={button} className="w-[380px] !p-0">
          <div ref={menu} role="menu" aria-label="Change event">
            <div className="p-1.5">
              {groups.map(({ key, list }) => (
                <div key={key} role="group" aria-label={STATES[key].group}>
                  <div className="px-3 pt-2 pb-1 text-[13px] font-semibold text-muted" aria-hidden>{STATES[key].group}</div>
                  {list.map(e => (
                    <button key={e.id} role="menuitemradio" aria-checked={e.id === event.id} tabIndex={-1} className="event-item"
                      onClick={() => {
                        close();
                        if (e.id === event.id) return;
                        openEvent(e.id);
                        toast(`You’re now in ${e.name}`);
                      }}>
                      <DateTile date={e.startDate} on={e.id === event.id} />
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="block font-semibold [overflow-wrap:anywhere]">{e.name}</span>
                        <span className="block text-[13px] text-muted">{e.place}, {showDays(e.startDate, e.endDate)}</span>
                      </span>
                      {e.id === event.id && <Check size={19} className="flex-none text-accent" aria-hidden />}
                    </button>
                  ))}
                </div>
              ))}
            </div>
            {can(user, eventsPage.rule) && (
              <div className="sticky bottom-0 border-t border-line bg-card p-1.5">
                <Link to="/events" role="menuitem" tabIndex={-1} className="event-item !min-h-10 text-[15px] font-semibold" onClick={() => close()}>
                  <Settings2 size={18} className="ml-3 flex-none text-muted" aria-hidden />{user?.role === 'Owner' ? 'Manage events' : 'See my events'}
                </Link>
              </div>
            )}
          </div>
        </Drop>
      )}
    </div>
  );
}

export const EventFacts = ({ event }: { event: EventInfo }) => (
  <span className="block space-y-0.5 text-[14px] text-muted">
    <span className="flex items-center gap-1.5"><MapPin size={15} className="flex-none" aria-hidden />{event.place}</span>
    <span className="flex items-center gap-1.5"><CalendarDays size={15} className="flex-none" aria-hidden />{showDays(event.startDate, event.endDate)}</span>
  </span>
);
