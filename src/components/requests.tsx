// What guests asked for on the public page, and the link to that page.
import { useState } from 'react';
import { CheckCircle2, Copy, ExternalLink, Inbox, Mail, MessageCircle, Phone, Plus, Trash2, X } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { showDate, showNear } from '../../shared/dates';
import { MAX_QUESTIONS, nightsOf, rupees } from '../../shared/rules';
import type { Ask, Booking, Question, GuestRequest, RequestForm, Requests, RoomWithCounts } from '../../shared/types';
import { t } from '../i18n';
import { api } from '../lib/api';
import { refresh } from '../lib/data';
import { useCan, useEvent } from '../lib/session';
import { useWho } from '../lib/who';
import { whatsApp } from '../lib/whatsapp';
import { BadgeField, useBadges } from './badge';
import { useForceable, WhatsAppLink } from './bookings';
import { roomsOf } from './family';
import { SearchBox } from './fields';
import { NOT_PAID, type Pay, payBody, PaymentFields, payNote } from './payments';
import { RoomPlanFields, useRoomPlan } from './roomplan';
import { toast } from './toast';
import { Button, Chip, Confirm, Dialog, Editable, Empty, IconButton, Notice, Segments, Switch, TextArea, TextField, useAction } from './ui';

/** Who was just given a bed, with their receipt to send */
export function Saved({ guests, onClose }: { guests: Booking[]; onClose: () => void }) {
  const [b] = guests;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] border border-(--green) p-3 pl-4">
      <CheckCircle2 size={20} className="flex-none text-(--green)" aria-hidden />
      <div className="min-w-0 flex-1 basis-40">
        <p className="font-semibold [overflow-wrap:anywhere]">{guests.map(g => g.guestName).join(', ')}</p>
        <p className="text-[14px] text-muted">Booking {b.bookingId}, {roomsOf(guests)}{b.amountPaid > 0 && `, ${rupees(b.amountPaid)} paid`}</p>
      </div>
      <WhatsAppLink guests={guests} label="Send receipt" />
      <IconButton icon={X} label="Hide this" onClick={onClose} />
    </div>
  );
}

export const requestLink = (token: string) => `${window.location.origin}${window.location.pathname}#/request/${token}`;

const KINDS = [
  { value: 'New', label: 'New', none: 'No new requests' }, { value: 'Approved', label: 'Approved', none: 'No approved requests' },
  { value: 'Refused', label: 'Refused', none: 'No refused requests' }, { value: 'All', label: 'All', none: 'No requests yet' },
] as const;
type Kind = (typeof KINDS)[number]['value'];

/** Everything guests asked for. The new ones come first, since they wait for an answer. */
export function RequestList({ data: { open, requests }, rooms }: { data: Requests; rooms: RoomWithCounts[] }) {
  const owner = useCan(ROUTES['PUT /api/requests/link']);
  const [shown, setShown] = useState<Kind>('New');
  const [q, setQ] = useState('');
  const [approving, setApproving] = useState<GuestRequest | null>(null);
  const [refusing, setRefusing] = useState<GuestRequest | null>(null);
  const [approved, setApproved] = useState<Booking[]>([]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const of = (kind: Kind) => (kind === 'All' ? requests : requests.filter(r => r.status === kind));
  const list = of(shown).filter(r => { const all = `${r.people.map(p => `${p.guestName} ${p.contact}`).join(' ')} ${r.contact} ${r.city} ${r.roomNo}`.toLowerCase(); return words.every(w => all.includes(w)); });
  return (
    <div className="max-w-3xl space-y-4">
      {approved.length > 0 && <Saved guests={approved} onClose={() => setApproved([])} />}
      <div className="flex flex-wrap items-center gap-3">
        <Segments<Kind> label="Which requests" value={shown} onChange={setShown} options={KINDS.map(({ value, label }) => ({ value, label, count: of(value).length }))} />
        <SearchBox label="Name, phone or city" className="min-w-0 flex-1 basis-56" value={q} onChange={setQ} />
      </div>
      <section className="card overflow-hidden" aria-label="Requests">
        {list.length
          ? <ul>{list.map(r => <Row key={r.id} request={r} onApprove={() => setApproving(r)} onRefuse={() => setRefusing(r)} />)}</ul>
          : requests.length || open
            ? <Empty icon={Inbox} title={words.length ? 'No request matches' : KINDS.find(k => k.value === shown)!.none}>{requests.length ? undefined : 'They show here as soon as someone sends the form.'}</Empty>
            : <Empty icon={Inbox} title="No requests yet">{owner ? 'Turn the page on under Form and link, then share its link.' : 'The page is off. An Owner can turn it on here.'}</Empty>}
      </section>
      {approving && <ApproveDialog request={approving} rooms={rooms} onSaved={setApproved} onClose={() => setApproving(null)} />}
      {refusing && (
        <Confirm title={`Refuse ${refusing.people[0].guestName}’s request?`} action="Refuse" look="danger" onClose={() => setRefusing(null)} onConfirm={async () => {
          await api('POST', `/api/requests/${refusing.id}/refuse`);
          refresh();
          toast('The request is refused');
        }}>They aren’t told by themselves. You can message them on WhatsApp afterwards.</Confirm>
      )}
    </div>
  );
}

/** Off until an Owner turns it on, because anyone with the link can write. */
export function LinkCard({ open, token }: { open: boolean; token: string }) {
  const event = useEvent();
  const { busy, error, run } = useAction();
  const link = requestLink(token);
  const words = `${event?.name}, ${event?.place}\n${t('Ask for a room')}: ${link}`;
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
            <a className="btn btn-quiet btn-small" href={whatsApp('', words)} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} aria-hidden />Share on WhatsApp</a>
            <a className="btn btn-quiet btn-small" href={`mailto:?subject=${encodeURIComponent(`${event?.name}: ${t('Ask for a room')}`)}&body=${encodeURIComponent(words)}`}><Mail size={17} aria-hidden />Share by email</a>
            <a className="btn btn-quiet btn-small" href={link} target="_blank" rel="noopener noreferrer"><ExternalLink size={17} aria-hidden />See the page</a>
          </div>
        </div>
      )}
    </section>
  );
}

const ASKS = [['city', 'City'], ['leave', 'Leaving date'], ['notes', 'Notes']] as const;
const CHOICES: { value: Ask; label: string }[] = [{ value: 'off', label: 'Hide' }, { value: 'optional', label: 'Optional' }, { value: 'must', label: 'Required' }];

/** What the public page asks. */
export function FormCard({ form: saved }: { form: RequestForm }) {
  const [form, setForm] = useState(saved);
  const set = (patch: Partial<RequestForm>) => setForm(f => ({ ...f, ...patch }));
  const { busy, error, run } = useAction();
  const changed = JSON.stringify({ ...form, note: form.note.trim() }) !== JSON.stringify(saved);
  return (
    <section className="card p-5" aria-label="Questions on the form">
      <h2 className="text-[21px]">Questions on the form</h2>
      <p className="mt-1 mb-4 text-muted">Name, gender, phone and arrival day are always asked, because a booking needs them.</p>
      {error && <Notice tone="red">{error}</Notice>}
      <Editable><form onSubmit={e => {
        e.preventDefault();
        void run(async () => {
          await api('PUT', '/api/settings', { key: 'form', value: form });
          refresh();
          toast('The form is saved');
        });
      }}>
        <div className="divide-y divide-line rounded-[14px] border border-line">
          {ASKS.map(([key, label]) => (
            <div key={key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5">
              <span className="font-semibold">{label}</span>
              <Segments<Ask> label={label} value={form[key]} options={CHOICES} onChange={v => set({ [key]: v })} />
            </div>
          ))}
          <div className="px-4 py-1.5"><Switch label="Age group" hint={form.ages ? 'Guests say who is a child' : 'Off: everyone counts as an adult'} checked={form.ages} onChange={ages => set({ ages })} /></div>
          <div className="px-4 py-1.5"><Switch label="Family members" hint={form.family ? 'One person can ask for the whole family' : 'Off: each person sends their own request'} checked={form.family} onChange={family => set({ family })} /></div>
        </div>
        <Questions list={form.questions} onChange={questions => set({ questions })} />
        <div className="mt-6"><TextArea label="Note at the top of the form (optional)" rows={3} maxLength={500} value={form.note} onChange={e => set({ note: e.target.value })} /></div>
        <div className="mt-4"><Button type="submit" look="main" busy={busy} disabled={!changed}>Save form</Button></div>
      </form></Editable>
    </section>
  );
}

/** What the Owner asks besides, such as the train someone comes with */
function Questions({ list, onChange }: { list: Question[]; onChange: (list: Question[]) => void }) {
  const set = (i: number, patch: Partial<Question>) => onChange(list.map((q, at) => (at === i ? { ...q, ...patch } : q)));
  return (
    <div role="group" aria-label="Your own questions" className="mt-6">
      <h3 className="text-[17px]">Your own questions</h3>
      <p className="mt-0.5 mb-3 text-[14px] text-muted">The answers show with the request, and go into the notes of the booking.</p>
      {list.length > 0 && <ul className="mb-3 space-y-3">
        {list.map((q, i) => (
          <li key={q.id} className="rounded-[14px] border border-line p-4 pt-3">
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="font-semibold">Question {i + 1}</span>
              <IconButton icon={Trash2} label={`Remove question ${i + 1}`} onClick={() => onChange(list.filter((_, at) => at !== i))} />
            </div>
            <div className="grid gap-3">
              <TextField label="Question" required maxLength={80} placeholder="How will you travel here?" value={q.text} onChange={e => set(i, { text: e.target.value })} />
              <Choices value={q.choices} onChange={choices => set(i, { choices })} />
              <Switch label="Required" checked={q.must} onChange={must => set(i, { must })} />
            </div>
          </li>
        ))}
      </ul>}
      {list.length < MAX_QUESTIONS
        ? <Button icon={Plus} onClick={() => onChange([...list, { id: Math.random().toString(36).slice(2, 10), text: '', must: false, choices: [] }])}>Add a question</Button>
        : <p className="text-[14px] text-muted">{`The form can have at most ${MAX_QUESTIONS} questions of your own`}</p>}
    </div>
  );
}

/** Written on one line, as that is the fastest way to type a few words */
function Choices({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join(', '));
  return <TextField label="Answers to choose from (optional)" maxLength={400} placeholder="Car, Bus, Train" hint="Put a comma between them. Leave it empty to let guests write their own answer."
    value={text} onChange={e => { setText(e.target.value); onChange(e.target.value.split(',').map(x => x.trim()).filter(Boolean)); }} />;
}

/** What they answered to those questions */
const Answers = ({ of }: { of: GuestRequest['answers'] }) => (of.length ? (
  <dl className="my-1 space-y-0.5 text-[14px]" translate="no">
    {of.map(a => <div key={a.question} className="[overflow-wrap:anywhere]"><dt className="inline text-muted">{a.question}</dt> <dd className="inline">{a.answer}</dd></div>)}
  </dl>
) : null);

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
      <Answers of={r.answers} />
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
        <Answers of={r.answers} />
        {r.notes && <p className="text-[14px] [overflow-wrap:anywhere]" translate="no">{r.notes}</p>}
        <RoomPlanFields plan={plan} nights={r.people.map(p => nightsOf({ status: 'Reserved', checkIn: '', estCheckIn: p.arrive, estCheckOut: p.leave }))} onPick={() => setPay(NOT_PAID)} />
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
