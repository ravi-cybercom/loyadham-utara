import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, ChevronRight, Inbox, Plus } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { amountDue, dueState, roomOn, rupees } from '../../shared/rules';
import type { Booking, Dashboard, Requests } from '../../shared/types';
import { GuestRow, MoveDialog, type Move } from '../components/bookings';
import { BackupNote } from '../components/backup';
import { PassDialog, ScanButton } from '../components/scan';
import { Button, Count, Empty, Loaded, PageHead, Stat } from '../components/ui';
import { useApi } from '../lib/data';
import { useCan } from '../lib/session';

export default function Today() {
  const state = useApi<Dashboard>('/api/dashboard');
  const canBook = useCan(ROUTES['POST /api/bookings']);
  const canBackUp = useCan(ROUTES['GET /api/events/:id/backup']);
  const canAnswer = useCan(ROUTES['GET /api/requests']);
  const asked = useApi<Requests>(canAnswer ? '/api/requests' : null).data?.requests.filter(r => r.status === 'New').length ?? 0;
  const [move, setMove] = useState<Move>(null);
  const [pass, setPass] = useState('');
  const navigate = useNavigate();

  return (
    <>
      <PageHead title="Today" beside
        note={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })}>
        {canBook && <ScanButton onFound={setPass} />}
        {canBook && <Button edits look="main" icon={Plus} onClick={() => navigate('/bookings')}>New booking</Button>}
      </PageHead>
      {asked > 0 && (
        <Link to="/requests" className="card mb-5 flex items-center gap-3 px-5 py-3.5 hover:bg-sunken">
          <Inbox size={20} className="flex-none text-(--accent)" aria-hidden />
          <span className="min-w-0 flex-1 font-semibold">{asked === 1 ? '1 new room request is waiting' : `${asked} new room requests are waiting`}</span>
          <ChevronRight size={18} className="flex-none text-muted" aria-hidden />
        </Link>
      )}
      {canBackUp && state.data && <BackupNote backup={state.data.backup} />}
      <Loaded state={state}>{data => <Overview data={data} act={canBook ? setMove : undefined} />}</Loaded>
      {pass && <PassDialog key={pass} id={pass} act={setMove} onClose={() => setPass('')} />}
      <MoveDialog move={move} onClose={() => setMove(null)} />
    </>
  );
}

function Overview({ data, act }: { data: Dashboard; act?: (m: Move) => void }) {
  const { rooms, today, byDate } = data;
  const everyone = useMemo(() => rooms.flatMap(r => r.guests), [rooms]);
  const s = useMemo(() => {
    const all = rooms.flatMap(r => r.guests);
    const state = (b: Booking) => dueState(b, today);
    const inHouse = all.filter(b => b.status === 'Checked In');
    const reserved = all.filter(b => b.status === 'Reserved');
    const open = rooms.filter(r => r.active).map(r => (byDate ? roomOn(r, today, today) : r));
    const late = (b: Booking) => (state(b) === 'overdue' ? 0 : 1);
    const sorted = (list: Booking[]) => list.filter(state).sort((a, b) => late(a) - late(b) || a.roomNo.localeCompare(b.roomNo, 'en', { numeric: true }));
    const buildings = new Map<string, { beds: number; taken: number }>();
    for (const r of open) {
      const b = buildings.get(r.dormName || 'Other rooms') ?? { beds: 0, taken: 0 };
      b.beds += r.capacity;
      b.taken += r.guests.length;
      buildings.set(r.dormName || 'Other rooms', b);
    }
    return {
      inHouse, reserved, leaving: sorted(inHouse), arriving: sorted(reserved), buildings: [...buildings],
      beds: open.reduce((n, r) => n + r.capacity, 0),
      free: open.reduce((n, r) => n + Math.max(0, r.capacity - r.guests.length), 0),
      freeFor: (['Male', 'Female'] as const).map(g => open.filter(r => r.forGender === g).reduce((n, r) => n + Math.max(0, r.capacity - r.guests.length), 0)),
      split: open.some(r => r.forGender),
      owing: all.filter(b => amountDue(b) > 0).sort((a, b) => a.status.localeCompare(b.status) || a.roomNo.localeCompare(b.roomNo, 'en', { numeric: true })),
      charges: rooms.some(r => r.price > 0) || all.some(b => b.price > 0),
      repairs: rooms.filter(r => r.needsRepair),
    };
  }, [rooms, today, byDate]);
  const overdue = s.leaving.filter(b => dueState(b, today) === 'overdue').length;
  const lateArrivals = s.arriving.filter(b => dueState(b, today) === 'overdue').length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Guests staying" value={s.inHouse.length} note={`${s.reserved.length} more reserved`} />
        <Stat label="Beds free" value={s.free} note={s.split ? `of ${s.beds}. Only men: ${s.freeFor[0]}, only women: ${s.freeFor[1]}` : `of ${s.beds} in open rooms`} />
        <Stat label="To arrive" value={s.arriving.length} note={lateArrivals ? `${lateArrivals} late` : 'today'} />
        <Stat label="To leave" value={s.leaving.length} note={overdue ? `${overdue} overdue` : 'today'} alert={overdue > 0} />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="contents xl:block xl:space-y-5">
          <People title="Arriving" none="No one else is due to arrive today" list={s.arriving} act={act} all={everyone} />
          {s.charges && <People title="Not paid" none="Everyone has paid" list={s.owing} act={act} all={everyone}
            note={`${rupees(s.owing.reduce((n, b) => n + amountDue(b), 0))} still to come, ${rupees(data.collected)} received today${data.collectedUpi ? ` (${rupees(data.collectedUpi)} by UPI)` : ''}`} />}
          <section className="card p-5 max-xl:order-1">
            <h2 className="mb-4 text-[21px]">Beds by building</h2>
            <ul className="space-y-4">
              {s.buildings.map(([name, b]) => (
                <li key={name}>
                  <div className="mb-1 flex justify-between gap-3"><span>{name}</span><span className="text-muted">{b.taken} of {b.beds}</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-sunken">
                    <div className="h-full rounded-full bg-(--accent-fill)" style={{ width: `${Math.min(100, (b.taken / b.beds) * 100)}%` }} />
                  </div>
                </li>
              ))}
              {!s.buildings.length && <li className="text-muted">Rooms you add will show here.</li>}
            </ul>
          </section>
        </div>
        <div className="contents xl:block xl:space-y-5">
          <People title="Leaving" none="No one else is due to leave today" list={s.leaving} act={act} all={everyone} />
          <section className="card p-5 max-xl:order-1">
            <h2 className="mb-1 text-[21px]">Rooms needing repair</h2>
            <p className="mb-3 text-[14px] text-muted">Open tickets marked High or Critical</p>
            {s.repairs.length
              ? <ul className="flex flex-wrap gap-2">{s.repairs.map(r => <li key={r.id} className="rounded-[11px] border border-line px-3 py-1.5"><strong>{r.number}</strong> <span className="text-[14px] text-muted">{r.dormName}</span></li>)}</ul>
              : <p>None right now.</p>}
          </section>
        </div>
      </div>
    </div>
  );
}

const People = ({ title, list, none, note, act, all }: { title: string; note?: string; list: Booking[]; all: Booking[]; none: string; act?: (m: Move) => void }) => (
  <section className="card overflow-hidden">
    <div className="border-b border-line px-5 py-4">
      <h2 className="text-[21px]">{title} {list.length > 0 && <Count n={list.length} />}</h2>
      {note && <p className="mt-0.5 text-[14px] text-muted">{note}</p>}
    </div>
    {list.length
      ? <ul className="xl:max-h-[460px] xl:overflow-y-auto">{list.map(b => <GuestRow key={b.id} booking={b} act={act} all={all} />)}</ul>
      : <Empty icon={CheckCircle2} title={none} />}
  </section>
);
