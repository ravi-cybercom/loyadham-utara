// Prices and payments, wherever a guest or a room is shown.
import { lazy, Suspense, useState } from 'react';
import { Check } from 'lucide-react';
import { showDate } from '../../shared/dates';
import { amountDue, discountOf, rupees, upiLink } from '../../shared/rules';
import type { Booking, PaidVia, Settings } from '../../shared/types';
import { api } from '../lib/api';
import { refresh, useApi } from '../lib/data';
import { useCan } from '../lib/session';
import type { Who } from '../lib/who';
import { FamilyList, useFamily } from './family';
import { toast } from './toast';
import { Button, Chip, Dialog, Field, Notice, Segments, Switch, useAction } from './ui';

const Qr = lazy(() => import('./Qr'));

/** "Paid ₹400", "₹500 not paid", or both after a part payment; nothing where there is no charge. */
export function PayChip({ booking: b, onPay }: { booking: Booking; /** makes the unpaid amount a button */ onPay?: () => void }) {
  const due = amountDue(b);
  return <>
    {(b.paid || b.amountPaid > 0) && <Chip tone="green" icon={Check}>Paid {rupees(b.amountPaid)}</Chip>}
    {due > 0 && (onPay
      ? <button className="min-h-6 rounded-full hover:opacity-80" title={`Take payment from ${b.guestName}`} onClick={onPay}><Chip tone="amber">{rupees(due)} not paid</Chip></button>
      : <Chip tone="amber">{rupees(due)} not paid</Chip>)}
  </>;
}

/** Each time money came in and the discount, with the day and who did it */
export const payLines = (b: Booking, who: Who) => [
  // A receipt of nothing only marks when the rest became a discount
  ...b.receipts.filter(r => r.amount > 0).map(r => [
    r.via ? `${rupees(r.amount)} by ${r.via === 'UPI' ? 'UPI' : 'cash'}` : `${rupees(r.amount)} paid`, r.date && showDate(r.date), r.by && `taken by ${who(r.by)}`,
  ]),
  ...(discountOf(b) > 0 ? [[`${rupees(discountOf(b))} discount`, b.paidAt && showDate(b.paidAt), b.paidBy && `given by ${who(b.paidBy)}`]] : []),
].map(line => line.filter(Boolean).join(', '));

/** What a form holds about a payment. The amount stays text while they type. */
export type Rest = 'later' | 'discount';
export interface Pay { paid: boolean; amount: string; via: PaidVia | ''; /** what happens to the part they didn't pay */ rest: Rest }
export const NOT_PAID: Pay = { paid: false, amount: '', via: 'Cash', rest: 'later' };
export const payBody = (p: Pay) => (p.paid ? { paid: true, amountPaid: Number(p.amount), paidVia: p.via, rest: p.rest } : { paid: false });

export function MoneyField({ label, value, onChange, min = 0, hint, autoFocus }: {
  label: string; value: string; onChange: (v: string) => void; min?: number; hint?: string; autoFocus?: boolean;
}) {
  return (
    <Field label={label} hint={hint && <span aria-live="polite">{hint}</span>}>{id => (
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center text-muted" aria-hidden>₹</span>
        <input id={id} className="input money !pl-8" type="number" inputMode="numeric" required min={min} max={1_000_000} step={1} autoComplete="off" autoFocus={autoFocus}
          value={value} onChange={e => onChange(e.target.value)} />
      </div>
    )}</Field>
  );
}

function compare(price: number, amount: string) {
  if (amount === '') return 'What they really paid';
  const less = price - Number(amount);
  if (less > 0) return `${rupees(less)} less than ${rupees(price)}`;
  return less < 0 ? `${rupees(-less)} more than the price` : 'The full price';
}

export const AmountField = ({ price, value, onChange, autoFocus }: { price: number; value: string; onChange: (v: string) => void; autoFocus?: boolean }) =>
  <MoneyField label="Amount received" value={value} onChange={onChange} hint={compare(price, value)} autoFocus={autoFocus} />;

/** Someone paid less: they still owe the rest, or it is a discount. */
export function RestField({ price, amount, value, onChange }: { price: number; amount: string; value: Rest; onChange: (v: Rest) => void }) {
  const less = price - Number(amount);
  if (amount === '' || less <= 0) return null;
  const label = `The other ${rupees(less)}`;
  return (
    <div>
      <div className="mb-1 text-[14px] font-semibold">{label}</div>
      <Segments<Rest> label={label} value={value} onChange={onChange} options={[{ value: 'later', label: 'They pay later' }, { value: 'discount', label: 'Discount' }]} />
      <p className="mt-1 text-[13px] text-muted">{value === 'later' ? 'It stays on the not paid list, and you’re asked again at check-out' : 'They never have to pay it'}</p>
    </div>
  );
}

/** Cash or UPI, with a code to scan for exactly this amount. */
export function PaidBy({ value, amount, note, onChange }: { value: PaidVia | ''; amount: string; /** what their bank statement will say */ note: string; onChange: (v: PaidVia) => void }) {
  const upi = useApi<Settings>('/api/settings').data?.upi;
  const owner = useCan({ roles: ['Owner'] });
  const n = Number(amount);
  return (
    <div className="space-y-3">
      <div>
        <div className="mb-1 text-[14px] font-semibold">Paid by</div>
        <Segments<PaidVia> label="Paid by" value={value as PaidVia} onChange={onChange} options={[{ value: 'Cash', label: 'Cash' }, { value: 'UPI', label: 'UPI' }]} />
      </div>
      {value === 'UPI' && upi && (upi.id ? n > 0 && Number.isInteger(n) && (
        <div className="flex flex-wrap items-center gap-4">
          <Suspense fallback={<div className="skeleton size-[180px]" role="status" aria-label="Loading" />}>
            <Qr size={180} text={upiLink(upi, n, note)} label={`UPI QR code for ${rupees(n)}`} />
          </Suspense>
          <div className="min-w-0 flex-1 basis-36 text-[14px] text-muted">
            <p className="text-[21px] font-semibold text-ink">{rupees(n)}</p>
            <p>The guest scans this with any UPI app.</p>
            <p className="mt-1 [overflow-wrap:anywhere]" translate="no">{upi.id}</p>
            <p className="mt-1">Save after you see the money arrive.</p>
          </div>
        </div>
      ) : owner && <p className="text-[14px] text-muted">To show a QR code here, add your UPI ID in Settings.</p>)}
    </div>
  );
}

/** "Has this guest paid?", with the amount they really paid. */
export function PaymentFields({ price, people = 1, before = 0, note, value, onChange }: { price: number; people?: number; /** paid earlier */ before?: number; note: string; value: Pay; onChange: (p: Pay) => void }) {
  return (
    <div role="group" aria-label="Payment" className={`col-span-full space-y-3 rounded-[14px] border p-4 ${value.paid ? 'border-(--green)' : 'border-line'}`}>
      <Switch label="Payment received" hint={before > 0 ? `${rupees(price)} left to pay, ${rupees(before)} is paid already` : people > 1 ? `${rupees(price)} for the stay of ${people} guests` : `${rupees(price)} for this guest’s stay`} checked={value.paid}
        onChange={paid => onChange({ ...value, paid, amount: paid ? String(price) : '' })} />
      {value.paid && <>
        <AmountField price={price} value={value.amount} onChange={amount => onChange({ ...value, amount })} />
        <RestField price={price} amount={value.amount} value={value.rest} onChange={rest => onChange({ ...value, rest })} />
        <PaidBy value={value.via} amount={value.amount} note={note} onChange={via => onChange({ ...value, via })} />
      </>}
    </div>
  );
}

export const payNote = (b: Pick<Booking, 'guestName' | 'roomNo'>) => `Room ${b.roomNo} ${b.guestName}`;

export function PayDialog({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const family = useFamily(booking);
  const price = family.all.reduce((n, b) => n + amountDue(b), 0);
  // Until they type an amount, it follows what is owed
  const [typed, setTyped] = useState<string | null>(null);
  const amount = typed ?? String(price);
  const [via, setVia] = useState<PaidVia>('Cash');
  const [rest, setRest] = useState<Rest>('later');
  const part = rest === 'later' && Number(amount) < price;
  const { busy, error, run } = useAction();
  return (
    <Dialog title={`Payment from ${booking.guestName}`} note={`Room ${booking.roomNo}, ${rupees(price)} to pay`} width={420} onClose={onClose}
      onSubmit={() => run(async () => {
        await api('POST', `/api/bookings/${booking.id}/payment`, { amountPaid: Number(amount), paidVia: via, rest, family: family.ids });
        refresh();
        toast(`${booking.guestName} paid ${rupees(Number(amount))}`);
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy} icon={Check}>{part ? 'Save part payment' : 'Mark as paid'}</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <div className="space-y-4">
        <FamilyList family={family} />
        <AmountField price={price} value={amount} onChange={setTyped} autoFocus />
        <RestField price={price} amount={amount} value={rest} onChange={setRest} />
        <PaidBy value={via} amount={amount} note={payNote(booking)} onChange={setVia} />
      </div>
    </Dialog>
  );
}
