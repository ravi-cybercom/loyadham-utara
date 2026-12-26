import { useMemo, useState } from 'react';
import { ClipboardList, Printer } from 'lucide-react';
import { showDate } from '../../shared/dates';
import { amountDue } from '../../shared/rules';
import type { Dashboard, RoomWithGuests } from '../../shared/types';
import { ForChip } from '../components/bookings';
import { PayChip } from '../components/payments';
import { ExportButton } from '../components/excel';
import PrintHead from '../components/PrintHead';
import { Filter } from '../components/fields';
import { BookingChip, Button, Empty, Loaded, PageHead, Scroll } from '../components/ui';
import { useApi } from '../lib/data';
import { roomGuestSheet } from '../lib/excel';
import { print } from '../lib/print';

const unique = (list: string[]) => [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b));

// On a phone these go under the guest's name instead
const WIDE = 'max-sm:hidden';

export default function RoomDetails() {
  const state = useApi<Dashboard>('/api/dashboard');
  const [f, setF] = useState({ dorm: '', type: '', city: '', status: '', payment: '' });
  const set = (patch: Partial<typeof f>) => setF(old => ({ ...old, ...patch }));

  const rooms = useMemo(() => state.data?.rooms.filter(r => r.guests.length) ?? [], [state.data]);
  const shown = useMemo(() => rooms
    .filter(r => (!f.dorm || r.dormName === f.dorm) && (!f.type || r.type === f.type))
    .map(r => ({ ...r, guests: r.guests.filter(g => (!f.city || g.city === f.city) && (!f.status || g.status === f.status)
      && (!f.payment || (f.payment === 'Paid' ? g.paid : amountDue(g) > 0))) }))
    .filter(r => r.guests.length), [rooms, f]);
  const guests = shown.reduce((n, r) => n + r.guests.length, 0);
  const buildings = group(shown);
  const charges = rooms.some(r => r.guests.some(g => g.price > 0 || g.paid));

  return (
    <>
      <PageHead title="Room details" note={state.data && `${guests} guest${guests === 1 ? '' : 's'} in ${shown.length} room${shown.length === 1 ? '' : 's'}`}>
        <ExportButton name="guests by room" sheets={() => [roomGuestSheet(shown)]} disabled={!guests} />
        <Button icon={Printer} onClick={() => print()} disabled={!guests}>Print the list</Button>
      </PageHead>
      <PrintHead title="Guests by room" note={[f.dorm, f.type, f.city, f.status, f.payment].filter(Boolean).join(', ') || `${guests} guests`} />
      <div className="no-print mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Filter all="All buildings" value={f.dorm} options={unique(rooms.map(r => r.dormName))} onChange={dorm => set({ dorm })} />
        <Filter all="All types" value={f.type} options={unique(rooms.map(r => r.type))} onChange={type => set({ type })} />
        <Filter all="All cities" value={f.city} options={unique(rooms.flatMap(r => r.guests.map(g => g.city)))} onChange={city => set({ city })} />
        <Filter all="Staying and reserved" value={f.status} options={['Checked In', 'Reserved']} onChange={status => set({ status })} />
        {charges && <Filter all="Any payment" value={f.payment} options={['Paid', 'Not paid']} onChange={payment => set({ payment })} />}
      </div>
      <Loaded state={state}>{() => !guests
        ? <div className="card"><Empty icon={ClipboardList} title={rooms.length ? 'No guest matches' : 'No one is staying right now'} /></div>
        : <div className="space-y-5">{buildings.map(([name, list]) => (
          <section key={name} className="card overflow-hidden">
            <h2 className="border-b border-line px-5 py-4 text-[21px]">{name} <span className="font-normal text-muted">{list.reduce((n, r) => n + r.guests.length, 0)} guests</span></h2>
            <Scroll label={`Guests in ${name}`}>
              <table className="table">
                <thead><tr><th>Room</th><th>Guest</th><th className={WIDE}>City</th><th className={WIDE}>Gender</th><th className={WIDE}>Phone</th><th>Status</th>{charges && <th className={WIDE}>Payment</th>}<th className={WIDE}>Arrival</th></tr></thead>
                {/* A tbody for each room keeps it together on paper */}
                {list.map(r => (
                  <tbody key={r.id} className="room-rows break-inside-avoid">
                    {r.guests.map((g, i) => (
                      <tr key={g.id}>
                        {i === 0 && <td rowSpan={r.guests.length} className="align-top font-semibold">{r.number}<div className="text-[13px] font-normal text-muted">{r.type}</div><ForChip room={r} /></td>}
                        <td>{g.guestName}<div className="text-[13px] text-muted sm:hidden">{[g.gender, g.city].filter(Boolean).join(' · ')}<div>{g.contact}</div></div></td>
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
