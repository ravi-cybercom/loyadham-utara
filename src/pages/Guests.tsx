import { useState } from 'react';
import { Phone, Search, Users } from 'lucide-react';
import { showDate } from '../../shared/dates';
import type { Booking, GuestSummary, Page } from '../../shared/types';
import { BookingChip, Dialog, Empty, Loaded, PageHead, Pager } from '../components/ui';
import { query, useApi, useDebounced } from '../lib/data';

export default function Guests() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<GuestSummary | null>(null);
  const state = useApi<Page<GuestSummary>>(`/api/guests${query({ q: useDebounced(q.trim()), page })}`);

  return (
    <>
      <PageHead title="Guests" note="Everyone who has stayed or booked, taken from the bookings" />
      <div className="relative mb-4">
        <Search size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" aria-hidden />
        <input type="search" className="input !rounded-full !pl-11" aria-label="Find by name, phone or city" placeholder="Name, phone or city" value={q} onChange={e => { setQ(e.target.value); setPage(1); }} />
      </div>
      <Loaded state={state}>{({ data, pages, total }) => (
        <div className="card overflow-hidden">
          {data.length ? (
            <table className="table table-cards">
              <thead><tr><th>Guest</th><th>City</th><th>Phone</th><th className="num">Stays</th><th>Last room</th><th>Last status</th></tr></thead>
              <tbody>
                {data.map(g => (
                  <tr key={`${g.name}|${g.contact}`}>
                    <td className="lead"><button className="link min-h-9 text-left" onClick={() => setOpen(g)}>{g.name}</button></td>
                    <td data-label="City">{g.city || '–'}</td>
                    <td data-label="Phone">{g.contact || '–'}</td>
                    <td data-label="Stays" className="num">{g.stays}</td>
                    <td data-label="Last room">{g.lastRoom}, {showDate(g.lastDate)}</td>
                    <td data-label="Last status"><BookingChip status={g.lastStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty icon={Users} title={q ? 'No guest matches' : 'No guests yet'} />}
          <Pager page={page} pages={pages} total={total} onPage={setPage} />
        </div>
      )}</Loaded>
      {open && <GuestDialog guest={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function GuestDialog({ guest, onClose }: { guest: GuestSummary; onClose: () => void }) {
  const state = useApi<Page<Booking>>(`/api/bookings${query({ name: guest.name, contact: guest.contact, pageSize: 200 })}`);
  return (
    <Dialog title={guest.name} note={[guest.gender, guest.city].filter(Boolean).join(', ')} onClose={onClose}>
      {guest.contact && <a className="btn btn-quiet mb-4" href={`tel:${guest.contact.replace(/[^\d+]/g, '')}`}><Phone size={17} aria-hidden />{guest.contact}</a>}
      <Loaded state={state} rows={2}>{({ data }) => (
        <ul className="divide-y divide-line">
          {/* The search also finds longer names, so keep exact matches only */}
          {data.filter(b => b.guestName.toLowerCase() === guest.name.toLowerCase() && b.contact === guest.contact).map(b => (
            <li key={b.id} className="flex items-center justify-between gap-3 py-3">
              <div><div className="font-semibold">Room {b.roomNo}</div><div className="text-[14px] text-muted">{showDate(b.checkIn || b.estCheckIn)}{(b.checkOut || b.estCheckOut) && ` to ${showDate(b.checkOut || b.estCheckOut)}`}</div></div>
              <BookingChip status={b.status} />
            </li>
          ))}
        </ul>
      )}</Loaded>
    </Dialog>
  );
}
