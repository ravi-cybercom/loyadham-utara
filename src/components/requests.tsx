// What guests asked for on the public page, and the link to that page.
import { useState } from 'react';
import { Copy, ExternalLink, Inbox, MessageCircle, Phone } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { showDate, showNear } from '../../shared/dates';
import type { Booking, GuestRequest, Requests, RoomWithCounts } from '../../shared/types';
import { t } from '../i18n';
import { api } from '../lib/api';
import { refresh, useApi } from '../lib/data';
import { useCan, useEvent } from '../lib/session';
import { useWho } from '../lib/who';
import { whatsApp } from '../lib/whatsapp';
import { BadgeField, useBadges } from './badge';
import { useForceable } from './bookings';
import { NOT_PAID, type Pay, payBody, PaymentFields, payNote } from './payments';
import { RoomPlanFields, useRoomPlan } from './roomplan';
import { toast } from './toast';
import { Button, Chip, Confirm, Count, Dialog, Editable, Empty, Loaded, Notice, Switch, useAction } from './ui';

export const requestLink = (token: string) => `${window.location.origin}${window.location.pathname}#/request/${token}`;

export default function RequestList({ rooms, onSaved }: { rooms: RoomWithCounts[]; /** everyone who now has a bed */ onSaved: (guests: Booking[]) => void }) {
  const state = useApi<Requests>('/api/requests');
  const owner = useCan(ROUTES['PUT /api/requests/link']);
  const [approving, setApproving] = useState<GuestRequest | null>(null);
  const [refusing, setRefusing] = useState<GuestRequest | null>(null);
  return (
    <Loaded state={state}>{({ open, token, requests }) => {
      const fresh = requests.filter(r => r.status === 'New').length;
      return (
        <div className="space-y-5">
          {owner && <LinkCard open={open} token={token} />}
          <section className="card overflow-hidden">
            <div className="border-b border-line px-5 py-4">
              <h2 className="text-[21px]">Requests {fresh > 0 && <Count n={`${fresh} new`} />}</h2>
              <p className="mt-0.5 text-[14px] text-muted">Nobody gets a bed until you approve and choose a room</p>
            </div>
            {requests.length
              ? <ul>{requests.map(r => <Row key={r.id} request={r} onApprove={() => setApproving(r)} onRefuse={() => setRefusing(r)} />)}</ul>
              : <Empty icon={Inbox} title="No requests yet">{open ? 'They show here as soon as someone sends the form.' : owner ? 'Turn the page on, then share its link.' : 'The page is off. An Owner can turn it on here.'}</Empty>}
          </section>
          {approving && <ApproveDialog request={approving} rooms={rooms} onSaved={onSaved} onClose={() => setApproving(null)} />}
          {refusing && (
            <Confirm title={`Refuse ${refusing.people[0].guestName}’s request?`} action="Refuse" look="danger" onClose={() => setRefusing(null)} onConfirm={async () => {
              await api('POST', `/api/requests/${refusing.id}/refuse`);
              refresh();
              toast('The request is refused');
            }}>They aren’t told by themselves. You can message them on WhatsApp afterwards.</Confirm>
          )}
        </div>
      );
    }}</Loaded>
  );
}

/** Off until an Owner turns it on, because anyone with the link can write. */
function LinkCard({ open, token }: { open: boolean; token: string }) {
  const event = useEvent();
  const { busy, error, run } = useAction();
  const link = requestLink(token);
  return (
    <section className="card p-5" aria-label="Public page">
      {error && <Notice tone="red">{error}</Notice>}
      <Editable>
        <Switch label="Let guests ask for a room online" hint={open ? 'On: anyone with this link can send a request, without signing in' : 'Off: the page is closed. Turn it on to get a link to share.'} checked={open}
          onChange={on => { if (!busy) void run(async () => { await api('PUT', '/api/requests/link', { open: on }); refresh(); toast(on ? 'The page is open' : 'The page is closed'); }); }} />
      </Editable>
      {open && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="mb-3 rounded-[11px] border border-line px-3.5 py-2.5 text-[15px] [overflow-wrap:anywhere]" translate="no">{link}</p>
          <div className="flex flex-wrap gap-2">
            <Button small icon={Copy} onClick={() => run(async () => { await navigator.clipboard.writeText(link); toast('The link is copied'); })}>Copy link</Button>
            <a className="btn btn-quiet btn-small" href={whatsApp('', `${event?.name}, ${event?.place}\n${t('Ask for a room')}: ${link}`)} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} aria-hidden />Share on WhatsApp</a>
            <a className="btn btn-quiet btn-small" href={link} target="_blank" rel="noopener noreferrer"><ExternalLink size={17} aria-hidden />See the page</a>
          </div>
        </div>
      )}
    </section>
  );
}

const kind = (p: GuestRequest['people'][number]) => (p.ageCategory === 'Child' ? `child (${p.gender.toLowerCase()})` : p.gender.toLowerCase());

/** Nobody has days or a phone of their own */
const allSame = (r: GuestRequest) => r.people.every(p => p.arrive === r.people[0].arrive && p.leave === r.people[0].leave && p.contact === r.contact);

/** Everyone with their own days, and their phone where it isn't the same for all */
const Each = ({ of: { people, contact } }: { of: GuestRequest }) => (
  <ul className="my-1 space-y-0.5 text-[14px]">
    {people.map((p, i) => (
      <li key={i} className="[overflow-wrap:anywhere]"><span translate="no">{p.guestName}</span><span className="text-muted">, {kind(p)}, {showNear(p.arrive)}{p.leave ? ` to ${showNear(p.leave)}` : ', no leaving date'}{people.some(x => x.contact !== contact) && p.contact && `, ${p.contact}`}</span></li>
    ))}
  </ul>
);

function Row({ request: r, onApprove, onRefuse }: { request: GuestRequest; onApprove: () => void; onRefuse: () => void }) {
  const event = useEvent();
  const who = useWho();
  const [first, ...others] = r.people;
  return (
    <li className="border-b border-line px-5 py-4 last:border-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold [overflow-wrap:anywhere]">{first.guestName}</span>
        {r.status === 'Approved' ? <Chip tone="green">Room {r.roomNo}</Chip> : r.status === 'Refused' ? <Chip tone="grey">Refused</Chip> : <Chip tone="blue">New</Chip>}
        <span className="text-[14px] text-muted">{r.people.length === 1 ? kind(first) : `${r.people.length} guests`}{r.city && `, ${r.city}`}</span>
      </div>
      {others.length > 0 && allSame(r) && <p className="text-[14px] [overflow-wrap:anywhere]">With {others.map(p => `${p.guestName}, ${kind(p)}`).join('; ')}</p>}
      {allSame(r)
        ? <p className="text-[14px] text-muted">Arrives {showNear(r.arrive)}{r.leave && `, leaves ${showNear(r.leave)}`}{r.roomType && `, would like ${r.roomType}`}</p>
        : <Each of={r} />}
      {r.notes && <p className="text-[14px] [overflow-wrap:anywhere]">{r.notes}</p>}
      <p className="text-[13px] text-muted">Sent {showDate(r.createdAt.slice(0, 10))}{r.handledBy && `, answered by ${who(r.handledBy)}`}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <a className="btn btn-quiet btn-small" href={`tel:${r.contact.replace(/[^\d+]/g, '')}`}><Phone size={15} aria-hidden />{r.contact}</a>
        {r.status === 'Refused' && <a className="btn btn-quiet btn-small" target="_blank" rel="noopener noreferrer"
          href={whatsApp(r.contact, t(`${event?.name}: we’re sorry, we can’t give you a room for ${showDate(r.arrive)}.`))}><MessageCircle size={17} aria-hidden />Tell them</a>}
        {r.status === 'New' && <div className="ml-auto flex gap-2">
          <Button edits small onClick={onRefuse} aria-label={`Refuse ${first.guestName}’s request`}>Refuse</Button>
          <Button edits small look="main" onClick={onApprove} aria-label={`Approve ${first.guestName}’s request`}>Approve</Button>
        </div>}
      </div>
    </li>
  );
}

function ApproveDialog({ request: r, rooms, onSaved, onClose }: { request: GuestRequest; rooms: RoomWithCounts[]; onSaved: (guests: Booking[]) => void; onClose: () => void }) {
  const plan = useRoomPlan(rooms, r.people, '');
  const [pay, setPay] = useState(NOT_PAID);
  const badges = useBadges();
  const [badge, setBadge] = useState('');
  const n = r.people.length;
  const price = plan.prices.reduce((a, b) => a + b, 0);
  const save = useForceable(async force => {
    const b = await api<Booking>('POST', `/api/requests/${r.id}/approve`, { roomNos: plan.roomNos, badge, force, ...(price ? payBody(pay) : {}) });
    refresh();
    toast(plan.separate && new Set(plan.roomNos).size > 1 ? `${b.guestName} and family have beds in ${[...new Set(plan.roomNos)].join(', ')}` : `${b.guestName} has a bed in ${b.roomNo}`);
    onSaved(shareOut(b, r.people.map((p, i) => ({ guestName: p.guestName, roomNo: plan.roomNos[i], estCheckIn: p.arrive, estCheckOut: p.leave })), price, pay));
    onClose();
  });
  return (
    <Dialog title={`Approve ${r.people[0].guestName}’s request`} note={`${n === 1 ? '1 guest' : `${n} guests`}, from ${showDate(r.arrive)}`} width={480} onClose={onClose} onSubmit={save.submit}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={save.busy}>{n === 1 ? 'Reserve the bed' : `Reserve ${n} beds`}</Button></>}>
      {save.error && <Notice tone="red">{save.error}</Notice>}
      <div className="grid gap-4">
        {n > 1 || !r.notes ? <Each of={r} /> : null}
        {r.notes && <p className="text-[14px] [overflow-wrap:anywhere]" translate="no">{r.notes}</p>}
        <RoomPlanFields plan={plan} onPick={() => setPay(NOT_PAID)} />
        <BadgeField badges={badges} value={badge} onChange={setBadge} />
        {price > 0 && <PaymentFields price={price} people={n} note={payNote({ guestName: r.people[0].guestName, roomNo: plan.roomNos[0] })} value={pay} onChange={setPay} />}
      </div>
      {save.question}
    </Dialog>
  );
}

/** Everyone on one form as the receipt needs them: the first carries the whole price and payment. */
export function shareOut(lead: Booking, people: (Pick<Booking, 'guestName' | 'roomNo'> & Partial<Booking>)[], total: number, pay: Pay): Booking[] {
  const amountPaid = total && pay.paid ? Number(pay.amount) : 0;
  const paid = pay.paid && (amountPaid >= total || pay.rest === 'discount');
  return people.map((p, i) => ({ ...lead, ...p, ...(i ? { id: `${lead.id}-${i}`, price: 0, amountPaid: 0, paid: false } : { price: total, amountPaid, paid, paidVia: pay.via }) }));
}
