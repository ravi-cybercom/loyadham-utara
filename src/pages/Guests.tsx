import { useState } from 'react';
import { Check, Phone, Users } from 'lucide-react';
import { showDate } from '../../shared/dates';
import { rupees } from '../../shared/rules';
import type { Booking, GuestSummary, Page } from '../../shared/types';
import { ExportButton } from '../components/excel';
import { SearchBox } from '../components/fields';
import { PayChip } from '../components/payments';
import { BookingChip, Chip, Dialog, Empty, Loaded, PageHead, Pager } from '../components/ui';
import { query, useApi, useDebounced } from '../lib/data';
import { allPages, guestSheet } from '../lib/excel';

export default function Guests() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<GuestSummary | null>(null);
  const state = useApi<Page<GuestSummary>>(`/api/guests${query({ q: useDebounced(q.trim()), page })}`, true);

  return (
    <>
      <PageHead title="Guests" note="Everyone who has stayed or booked, taken from the bookings">
        {!!state.data?.total && <ExportButton name="guests" sheets={async () => [guestSheet(await allPages(n => `/api/guests${query({ q: q.trim(), page: n, pageSize: 200 })}`))]} />}
      </PageHead>
      <SearchBox label="Name, phone or city" className="mb-4" value={q} onChange={v => { setQ(v); setPage(1); }} />
      <Loaded state={state}>{({ data, pages, total }) => (
        <div className={`card overflow-hidden transition-opacity ${state.stale ? 'opacity-60' : ''}`} aria-busy={state.stale}>
          <Pager top page={page} pages={pages} total={total} onPage={setPage} />
          {data.length ? (
            <table className="table table-cards">
              <thead><tr><th>Guest</th><th>City</th><th>Phone</th><th className="num">Stays</th><th>Last room</th><th>Last status</th><th>Payment</th></tr></thead>
              <tbody>
                {data.map(g => (
                  <tr key={`${g.name}|${g.contact}`}>
                    <td className="lead"><button className="link min-h-9 text-left" onClick={() => setOpen(g)}>{g.name}</button></td>
                    <td data-label="City">{g.city || '–'}</td>
                    <td data-label="Phone">{g.contact || '–'}</td>
                    <td data-label="Stays" className="num">{g.stays}</td>
                    <td data-label="Last room">{g.lastRoom}, {showDate(g.lastDate)}</td>
                    <td data-label="Last status"><BookingChip status={g.lastStatus} /></td>
                    <td data-label="Payment"><div className="flex flex-wrap items-center gap-1.5 max-md:justify-end">
                      {g.paid > 0 && <Chip tone="green" icon={Check}>Paid {rupees(g.paid)}</Chip>}
                      {g.due > 0 && <Chip tone="amber">{rupees(g.due)} not paid</Chip>}
                      {!g.paid && !g.due && <span className="text-muted">–</span>}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty icon={Users} title={q ? 'No guest matches' : 'No guests yet'} />}
          <Pager page={page} pages={pages} total={total} onPage={p => { setPage(p); window.scrollTo(0, 0); }} />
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
              <div className="flex flex-wrap justify-end gap-1.5"><PayChip booking={b} /><BookingChip status={b.status} /></div>
            </li>
          ))}
        </ul>
      )}</Loaded>
    </Dialog>
  );
}
