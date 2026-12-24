// Showing and switching events.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { CalendarDays, Check, ChevronsUpDown, MapPin, Settings2 } from 'lucide-react';
import { showDate } from '../../shared/dates';
import { eventState, sortEvents, type EventState } from '../../shared/rules';
import type { EventInfo } from '../../shared/types';
import { useEvent, useSession } from '../lib/session';
import { toast } from './toast';
import { Chip, Dialog, type Tone } from './ui';

export const STATES: Record<EventState, { label: string; tone: Tone }> = {
  current: { label: 'Now', tone: 'green' },
  upcoming: { label: 'Upcoming', tone: 'blue' },
  past: { label: 'Past', tone: 'grey' },
};

export const StateChip = ({ event }: { event: EventInfo }) => {
  const state = STATES[eventState(event)];
  return <Chip tone={state.tone}>{state.label}</Chip>;
};

export const eventDays = (e: EventInfo) => (e.startDate === e.endDate ? showDate(e.startDate) : `${showDate(e.startDate)} to ${showDate(e.endDate)}`);

/** The open event at the top of every page. A press shows the others. */
export function EventSwitcher() {
  const event = useEvent();
  const { events, openEvent, user } = useSession();
  const [open, setOpen] = useState(false);
  const owner = user?.role === 'Owner';
  if (!event) return null;
  const name = (
    <span className="min-w-0 text-left leading-tight">
      <span className="block truncate font-semibold">{event.name}</span>
      <span className="block truncate text-[13px] text-muted">{event.place}</span>
    </span>
  );
  if (events.length < 2 && !owner) return <div className="flex min-w-0 items-center py-1">{name}</div>;

  return <>
    <button className="-ml-2 flex min-h-11 min-w-0 items-center gap-2 rounded-[11px] px-2 hover:bg-sunken" onClick={() => setOpen(true)} aria-haspopup="dialog">
      {name}<span className="sr-only">Change event</span><ChevronsUpDown size={16} className="flex-none text-muted" aria-hidden />
    </button>
    {open && createPortal(
      <Dialog title="Change event" note="Every page shows the event you choose" onClose={() => setOpen(false)}
        footer={owner && <Link to="/events" className="btn btn-quiet" onClick={() => setOpen(false)}><Settings2 size={17} aria-hidden />Manage events</Link>}>
        <ul className="-mx-2 space-y-1">
          {sortEvents(events).map(e => (
            <li key={e.id}>
              <button aria-current={e.id === event.id || undefined}
                className={`flex w-full items-center gap-3 rounded-[11px] px-3 py-2.5 text-left ${e.id === event.id ? 'ring-1 ring-(--accent)' : 'hover:bg-sunken'}`}
                onClick={() => {
                  setOpen(false);
                  if (e.id === event.id) return;
                  openEvent(e.id);
                  toast(`You’re now in ${e.name}`);
                }}>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold [overflow-wrap:anywhere]">{e.name}</span>
                  <EventFacts event={e} />
                </span>
                {e.id === event.id ? <Check size={19} className="flex-none text-accent" aria-label="Open now" /> : <StateChip event={e} />}
              </button>
            </li>
          ))}
        </ul>
      </Dialog>, document.body)}
  </>;
}

export const EventFacts = ({ event }: { event: EventInfo }) => (
  <span className="flex flex-wrap gap-x-3 text-[14px] text-muted">
    <span className="flex items-center gap-1"><MapPin size={14} aria-hidden />{event.place}</span>
    <span className="flex items-center gap-1 whitespace-nowrap"><CalendarDays size={14} aria-hidden />{eventDays(event)}</span>
  </span>
);
