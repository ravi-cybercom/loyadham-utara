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
import { Filter, SearchBox } from './fields';
import { NOT_PAID, type Pay, payBody, PaymentFields, payNote } from './payments';
import { RoomPlanFields, useRoomPlan } from './roomplan';
import { toast } from './toast';
import { Button, Chip, Confirm, Dialog, Editable, Empty, IconButton, Notice, Pager, pressed, Scroll, Segments, Switch, TextArea, TextField, useAction } from './ui';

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
  { value: 'All', label: 'All', none: 'No requests yet' }, { value: 'New', label: 'New', none: 'No new requests' },
  { value: 'Approved', label: 'Approved', none: 'No approved requests' }, { value: 'Refused', label: 'Refused', none: 'No refused requests' },
] as const;
type Kind = (typeof KINDS)[number]['value'];

const NO_CITY = '-';
const cityKey = (r: GuestRequest) => r.city.toLowerCase() || NO_CITY;
const PER_PAGE = 50;
const countPeople = (list: GuestRequest[]) => list.reduce((n, r) => n + r.people.length, 0);

/** Everything guests asked for, in one table. The new ones come first, since they wait for an answer. */
export function RequestList({ data: { open, requests }, rooms }: { data: Requests; rooms: RoomWithCounts[] }) {
  const owner = useCan(ROUTES['PUT /api/requests/link']);
  const [f, setF] = useState({ kind: 'All' as Kind, city: '', q: '' });
  const [page, setPage] = useState(1);
  const set = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setPage(1); };
  const [approving, setApproving] = useState<GuestRequest | null>(null);
  const [refusing, setRefusing] = useState<GuestRequest | null>(null);
  const [seeing, setSeeing] = useState('');
  const [approved, setApproved] = useState<Booking[]>([]);

  // One spelling for each city, with how many asked from there
  const cities = new Map<string, { name: string; n: number }>();
  for (const r of requests) {
    const c = cities.get(cityKey(r));
    if (c) c.n++;
    else cities.set(cityKey(r), { name: r.city || t('No city'), n: 1 });
  }
  const city = cities.has(f.city) ? f.city : '';
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = requests.filter(r => {
    const all = `${r.people.map(p => `${p.guestName} ${p.contact}`).join(' ')} ${r.contact} ${r.city} ${r.roomNo}`.toLowerCase();
    return (!city || cityKey(r) === city) && words.every(w => all.includes(w));
  });
  const of = (kind: Kind) => (kind === 'All' ? found : found.filter(r => r.status === kind));
  const list = of(f.kind);
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const at = Math.min(page, pages);
  const act = { approve: setApproving, refuse: setRefusing };
  const seen = requests.find(r => r.id === seeing);
  return (
    <div className="space-y-4">
      {approved.length > 0 && <Saved guests={approved} onClose={() => setApproved([])} />}
      <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
        <Segments<Kind> label="Which requests" value={f.kind} onChange={kind => set({ kind })} options={KINDS.map(({ value, label }) => ({ value, label, count: of(value).length }))} />
        <SearchBox label="Name, phone or city" className="min-w-0 flex-1 basis-56" value={f.q} onChange={q => set({ q })} />
        <Filter all="All cities" value={city} onChange={v => set({ city: v })}
          options={[...cities].sort(([a, x], [b, y]) => Number(a === NO_CITY) - Number(b === NO_CITY) || x.name.localeCompare(y.name)).map(([value, c]) => ({ value, label: `${c.name} (${c.n})` }))} />
      </div>
      <div className="card overflow-hidden">
        {list.length ? <>
          <p className="border-b border-line px-4 py-3 text-[14px] text-muted">{list.length === 1 ? '1 request' : `${list.length} requests`}, {countPeople(list) === 1 ? '1 person' : `${countPeople(list)} people`}</p>
          <Scroll label="Requests">
            <table className="table table-cards table-short">
              <thead><tr><th>Guest</th><th>City</th><th>Family</th><th>Arrives</th><th>Leaves</th><th>Asked on</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{list.slice((at - 1) * PER_PAGE, at * PER_PAGE).map(r => <Row key={r.id} request={r} act={act} onSee={() => setSeeing(r.id)} />)}</tbody>
            </table>
          </Scroll>
          <Pager page={at} pages={pages} total={list.length} onPage={setPage} />
        </> : requests.length || open
          ? <Empty icon={Inbox} title={words.length || city ? 'No request matches' : KINDS.find(k => k.value === f.kind)!.none}>{requests.length ? undefined : 'They show here as soon as someone sends the form.'}</Empty>
          : <Empty icon={Inbox} title="No requests yet">{owner ? 'Turn the page on under Form and link, then share its link.' : 'The page is off. An Owner can turn it on here.'}</Empty>}
      </div>
      {seen && !approving && !refusing && <RequestDialog request={seen} act={act} onClose={() => setSeeing('')} />}
      {approving && <ApproveDialog request={approving} rooms={rooms} onSaved={guests => { setApproved(guests); setSeeing(''); }} onClose={() => setApproving(null)} />}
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
  return <TextField label="Answers to choose from (optional)" maxLength={400} placeholder="Like: Car, Bus, Train" hint="Put a comma between them. Leave it empty to let guests write their own answer."
    value={text} onChange={e => { setText(e.target.value); onChange(e.target.value.split(',').map(x => x.trim()).filter(Boolean)); }} />;
}

/** What they answered to those questions */
const Answers = ({ of }: { of: GuestRequest['answers'] }) => (of.length ? (
  <dl className="my-1 space-y-0.5 text-[14px]" translate="no">
    {of.map(a => <div key={a.question} className="[overflow-wrap:anywhere]"><dt className="inline text-muted">{a.question}</dt> <dd className="inline">{a.answer}</dd></div>)}
  </dl>
) : null);

const kind = (p: GuestRequest['people'][number]) => (p.ageCategory === 'Child' ? `child (${p.gender.toLowerCase()})` : p.gender.toLowerCase());

/** Everyone with their relation and days, and their phone where it isn't the same for all */
const Each = ({ of: { people, contact } }: { of: GuestRequest }) => (
  <ul className="my-1 space-y-1.5 text-[14px]">
    {people.map((p, i) => (
      <li key={i} className="[overflow-wrap:anywhere]"><span translate="no" className="font-semibold">{p.guestName}</span>{p.relation && <span> ({t(p.relation)})</span>}<span className="text-muted">, {kind(p)}, {showNear(p.arrive)}{p.leave ? ` to ${showNear(p.leave)}` : ', no leaving date'}{people.some(x => x.contact !== contact) && p.contact && `, ${p.contact}`}</span></li>
    ))}
  </ul>
);

interface Act { approve: (r: GuestRequest) => void; refuse: (r: GuestRequest) => void }

const RequestChip = ({ of: r }: { of: GuestRequest }) => (r.status === 'Approved' ? <Chip tone="green">Room {r.roomNo}</Chip> : r.status === 'Refused' ? <Chip tone="grey">Refused</Chip> : <Chip tone="blue">New</Chip>);

/** What can be done with a request now */
function Steps({ request: r, act }: { request: GuestRequest; act: Act }) {
  const event = useEvent();
  const name = r.people[0].guestName;
  if (r.status === 'New') return <>
    <Button edits small onClick={() => act.refuse(r)} aria-label={`Refuse ${name}’s request`}>Refuse</Button>
    <Button edits small look="main" onClick={() => act.approve(r)} aria-label={`Approve ${name}’s request`}>Approve</Button>
  </>;
  return r.status === 'Refused' ? <a className="btn btn-quiet btn-small" target="_blank" rel="noopener noreferrer"
    href={whatsApp(r.contact, t(`${event?.name}: we’re sorry, we can’t give you a room for ${showDate(r.arrive)}.`))}><MessageCircle size={17} aria-hidden />Tell them</a> : null;
}

function Row({ request: r, act, onSee }: { request: GuestRequest; act: Act; onSee: () => void }) {
  const [first] = r.people;
  const n = r.people.length;
  const count = (g: 'Male' | 'Female') => r.people.filter(p => p.ageCategory !== 'Child' && p.gender === g).length;
  const children = r.people.filter(p => p.ageCategory === 'Child').length;
  const [men, women] = [count('Male'), count('Female')];
  const made = [men && (men === 1 ? '1 man' : `${men} men`), women && (women === 1 ? '1 woman' : `${women} women`), children && (children === 1 ? '1 child' : `${children} children`)].filter(Boolean) as string[];
  return (
    <tr className="row-press" onClick={e => { if (pressed(e)) onSee(); }}>
      <td className="lead"><div>
        <button className="link py-0.5 text-left font-semibold [overflow-wrap:anywhere]" aria-label={`See ${first.guestName}’s request`} onClick={onSee}>{first.guestName}</button>
        <div className="text-[13px] font-normal whitespace-nowrap text-muted">{r.contact}</div>
      </div></td>
      <td data-label="City" className={`[overflow-wrap:anywhere] ${r.city ? '' : 'max-md:hidden'}`}>{r.city || <span className="text-muted">–</span>}</td>
      <td data-label="Family"><div className="max-md:flex max-md:gap-x-1.5"><strong>{n}</strong><div className="text-[13px] whitespace-nowrap text-muted">{made.map((m, i) => <span key={m}>{i > 0 && ', '}<span>{m}</span></span>)}</div></div></td>
      <td data-label="Arrives" className="whitespace-nowrap">{showDate(r.arrive)}</td>
      <td data-label="Leaves" className={`whitespace-nowrap ${r.leave ? '' : 'max-md:hidden'}`}>{r.leave ? showDate(r.leave) : <span className="text-muted">–</span>}</td>
      <td data-label="Asked on" className="whitespace-nowrap">{showDate(r.createdAt.slice(0, 10))}</td>
      <td data-label="Status" className="side"><RequestChip of={r} /></td>
      <td className={`actions ${r.status === 'Approved' ? 'max-md:hidden' : ''}`}><div className="flex items-center gap-2 md:justify-end"><Steps request={r} act={act} /></div></td>
    </tr>
  );
}

/** Everything one request says */
function RequestDialog({ request: r, act, onClose }: { request: GuestRequest; act: Act; onClose: () => void }) {
  const who = useWho();
  const n = r.people.length;
  return (
    <Dialog title={r.people[0].guestName} note={`${n === 1 ? '1 guest' : `${n} guests`}${r.city && `, ${r.city}`}`} width={520} onClose={onClose}
      footer={r.status === 'Approved' ? undefined : <Steps request={r} act={act} />}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <RequestChip of={r} />
          <a className="btn btn-quiet btn-small" href={`tel:${r.contact.replace(/[^\d+]/g, '')}`}><Phone size={15} aria-hidden />{r.contact}</a>
        </div>
        <Each of={r} />
        {r.roomType && <p className="text-[14px]">Would like {r.roomType}</p>}
        <Answers of={r.answers} />
        {r.notes && <p className="text-[14px] whitespace-pre-line [overflow-wrap:anywhere]" translate="no">{r.notes}</p>}
        <p className="text-[13px] text-muted">Sent {showDate(r.createdAt.slice(0, 10))}{r.handledBy && `, answered by ${who(r.handledBy)}`}</p>
      </div>
    </Dialog>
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
