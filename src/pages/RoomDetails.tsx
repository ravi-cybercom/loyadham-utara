import { useMemo, useState } from 'react';
import { Check, ClipboardList, Printer } from 'lucide-react';
import { showDate } from '../../shared/dates';
import { amountDue } from '../../shared/rules';
import type { Dashboard, RoomWithGuests } from '../../shared/types';
import { ForChip } from '../components/bookings';
import { PayChip } from '../components/payments';
import { ExportButton } from '../components/excel';
import PrintHead from '../components/PrintHead';
import { Filter } from '../components/fields';
import { Badge, BookingChip, Button, Count, Empty, Loaded, PageHead, Scroll } from '../components/ui';
import { useApi } from '../lib/data';
import { roomGuestSheet } from '../lib/excel';
import { print } from '../lib/print';

const unique = (list: string[]) => [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b));

// On a phone these go under the guest's name instead
const WIDE = 'max-sm:hidden';

// What this device shows, on the page, on paper and in Excel
const KEY = 'utara-room-details';
const ALL = { badge: true, payment: true };
const remembered = (): typeof ALL => {
  try {
    return { ...ALL, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return ALL;
  }
};

export default function RoomDetails() {
  const state = useApi<Dashboard>('/api/dashboard');
  const [f, setF] = useState({ dorm: '', type: '', city: '', badge: '', status: '', payment: '' });
  const set = (patch: Partial<typeof f>) => setF(old => ({ ...old, ...patch }));

  const rooms = useMemo(() => state.data?.rooms.filter(r => r.guests.length) ?? [], [state.data]);
  const [wanted, setWanted] = useState(remembered);
  const badges = useMemo(() => unique(rooms.flatMap(r => r.badges)), [rooms]);
  const priced = rooms.some(r => r.guests.some(g => g.price > 0 || g.paid));
  const [showBadge, charges] = [wanted.badge && badges.length > 0, wanted.payment && priced];
  // A filter for something that is hidden must not leave guests out
  const badge = showBadge ? f.badge : '';
  const payment = charges ? f.payment : '';
  const toggle = (key: keyof typeof ALL) => {
    const next = { ...wanted, [key]: !wanted[key] };
    setWanted(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage is blocked */ }
  };
  const shown = useMemo(() => rooms
    .filter(r => (!f.dorm || r.dormName === f.dorm) && (!f.type || r.type === f.type))
    .map(r => ({ ...r, guests: r.guests.filter(g => (!f.city || g.city === f.city) && (!badge || g.badge === badge) && (!f.status || g.status === f.status)
      && (!payment || (payment === 'Paid' ? g.paid : amountDue(g) > 0))) }))
    .filter(r => r.guests.length), [rooms, f, badge, payment]);
  const guests = shown.reduce((n, r) => n + r.guests.length, 0);
  const buildings = group(shown);

  return (
    <>
      <PageHead title="Room details" note={state.data && `${guests} guest${guests === 1 ? '' : 's'} in ${shown.length} room${shown.length === 1 ? '' : 's'}`}>
        <ExportButton name="guests by room" sheets={() => [roomGuestSheet(shown, { badge: showBadge, payment: charges })]} disabled={!guests} />
        <Button icon={Printer} onClick={() => print()} disabled={!guests}>Print the list</Button>
      </PageHead>
      <PrintHead title="Guests by room" note={[f.dorm, f.type, f.city, badge, f.status, payment].filter(Boolean).join(', ') || `${guests} guests`} />
      <div className="no-print mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Filter all="All buildings" value={f.dorm} options={unique(rooms.map(r => r.dormName))} onChange={dorm => set({ dorm })} />
        <Filter all="All types" value={f.type} options={unique(rooms.map(r => r.type))} onChange={type => set({ type })} />
        <Filter all="All cities" value={f.city} options={unique(rooms.flatMap(r => r.guests.map(g => g.city)))} onChange={city => set({ city })} />
        {showBadge && <Filter all="Any badge" value={f.badge} options={badges} onChange={badge => set({ badge })} />}
        <Filter all="Staying and reserved" value={f.status} options={['Checked In', 'Reserved']} onChange={status => set({ status })} />
        {charges && <Filter all="Any payment" value={f.payment} options={['Paid', 'Not paid']} onChange={payment => set({ payment })} />}
        {(badges.length > 0 || priced) && <div role="group" aria-label="Show in the list" className="col-span-full flex flex-wrap items-center gap-2 sm:ml-auto">
          <span className="text-[14px] text-muted" aria-hidden>Show</span>
          {badges.length > 0 && <button className="toggle-chip" aria-pressed={wanted.badge} onClick={() => toggle('badge')}>{wanted.badge && <Check size={15} aria-hidden />}Badge</button>}
          {priced && <button className="toggle-chip" aria-pressed={wanted.payment} onClick={() => toggle('payment')}>{wanted.payment && <Check size={15} aria-hidden />}Payment</button>}
        </div>}
      </div>
      <Loaded state={state}>{() => !guests
        ? <div className="card"><Empty icon={ClipboardList} title={rooms.length ? 'No guest matches' : 'No one is staying right now'} /></div>
        : <div className="space-y-5">{buildings.map(([name, list]) => (
          <section key={name} className="card overflow-hidden">
            <h2 className="border-b border-line px-5 py-4 text-[21px]">{name} <Count n={`${list.reduce((n, r) => n + r.guests.length, 0)} guests`} /></h2>
            <Scroll label={`Guests in ${name}`}>
              <table className="table">
                <thead><tr><th>Room</th><th>Guest</th><th className={WIDE}>City</th><th className={WIDE}>Gender</th><th className={WIDE}>Phone</th><th>Status</th>{charges && <th className={WIDE}>Payment</th>}<th className={WIDE}>Arrival</th></tr></thead>
                {/* A tbody for each room keeps it together on paper */}
                {list.map(r => (
                  <tbody key={r.id} className="room-rows break-inside-avoid">
                    {r.guests.map((g, i) => (
                      <tr key={g.id}>
                        {i === 0 && <td rowSpan={r.guests.length} className="align-top font-semibold">{r.number}<div className="text-[13px] font-normal text-muted">{r.type}</div><ForChip room={r} /></td>}
                        <td><span className="flex flex-wrap items-center gap-x-2 gap-y-1">{g.guestName}{showBadge && <Badge name={g.badge} />}</span><div className="text-[13px] text-muted sm:hidden">{[g.gender, g.city].filter(Boolean).join(' · ')}<div>{g.contact}</div></div></td>
                        <td className={WIDE}>{g.city || '–'}</td><td className={WIDE}>{g.ageCategory === 'Child' ? `${g.gender}, child` : g.gender}</td>
                        <td className={`whitespace-nowrap ${WIDE}`}>{g.contact || '–'}</td>
                        <td><BookingChip status={g.status} />{charges && <div className="mt-1 sm:hidden"><PayChip booking={g} /></div>}</td>
                        {charges && <td className={WIDE}>{g.price || g.paid ? <PayChip booking={g} /> : '–'}</td>}
                       <td className={`whitespace-nowrap ${WIDE}`}>{showDate(g.checkIn || g.estCheckIn)}</td>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </Scroll>
          </section>
        ))}</div>}
      </Loaded>
    </>
  );
}

function group(rooms: RoomWithGuests[]): [string, RoomWithGuests[]][] {
  const map = new Map<string, RoomWithGuests[]>();
  for (const r of rooms) map.set(r.dormName || 'Other rooms', [...(map.get(r.dormName || 'Other rooms') ?? []), r]);
  return [...map];
}
