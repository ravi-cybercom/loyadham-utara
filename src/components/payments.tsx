// Prices and payments, wherever a guest or a room is shown.
import { lazy, Suspense, useState } from 'react';
import { Check } from 'lucide-react';
import { showDate } from '../../shared/dates';
import { amountDue, discountOf, rupees, upiLink } from '../../shared/rules';
import type { Booking, PaidVia, Settings } from '../../shared/types';
import { api } from '../lib/api';
import { refresh, useApi } from '../lib/data';
import { useCan } from '../lib/session';
import { FamilySwitch, useFamily } from './family';
import { toast } from './toast';
import { Button, Chip, Dialog, Field, Notice, Segments, Switch, useAction } from './ui';

const Qr = lazy(() => import('./Qr'));

/** "Paid ₹400" or "₹500 not paid"; nothing where there is no charge. */
export function PayChip({ booking: b }: { booking: Booking }) {
  if (b.paid) return <Chip tone="green" icon={Check}>Paid {rupees(b.amountPaid)}</Chip>;
  const due = amountDue(b);
  return due ? <Chip tone="amber">{rupees(due)} not paid</Chip> : null;
}

/** The discount, and who took the money and when */
export const payLine = (b: Booking) => (b.paid
  ? [discountOf(b) > 0 && `${rupees(discountOf(b))} discount`, b.paidVia && `by ${b.paidVia === 'UPI' ? 'UPI' : 'cash'}`, `${showDate(b.paidAt)}${b.paidBy ? ` by ${b.paidBy}` : ''}`].filter(Boolean).join(', ')
  : '');

/** What a form holds about a payment. The amount stays text while they type. */
export interface Pay { paid: boolean; amount: string; via: PaidVia | '' }
export const NOT_PAID: Pay = { paid: false, amount: '', via: 'Cash' };
export const payBody = (p: Pay) => (p.paid ? { paid: true, amountPaid: Number(p.amount), paidVia: p.via } : { paid: false });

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
  if (less > 0) return `${rupees(less)} discount on ${rupees(price)}`;
  return less < 0 ? `${rupees(-less)} more than the price` : 'The full price';
}

export const AmountField = ({ price, value, onChange, autoFocus }: { price: number; value: string; onChange: (v: string) => void; autoFocus?: boolean }) =>
  <MoneyField label="Amount received" value={value} onChange={onChange} hint={compare(price, value)} autoFocus={autoFocus} />;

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
export function PaymentFields({ price, people = 1, note, value, onChange }: { price: number; people?: number; note: string; value: Pay; onChange: (p: Pay) => void }) {
  return (
    <div role="group" aria-label="Payment" className={`col-span-full space-y-3 rounded-[14px] border p-4 ${value.paid ? 'border-(--green)' : 'border-line'}`}>
      <Switch label="Payment received" hint={people > 1 ? `${rupees(price)} for the stay of ${people} guests` : `${rupees(price)} for this guest’s stay`} checked={value.paid}
        onChange={paid => onChange({ ...value, paid, amount: paid ? String(price) : '' })} />
      {value.paid && <>
        <AmountField price={price} value={value.amount} onChange={amount => onChange({ ...value, amount })} />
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
  const { busy, error, run } = useAction();
  return (
    <Dialog title={`Payment from ${booking.guestName}`} note={`Room ${booking.roomNo}, ${rupees(price)} to pay`} width={420} onClose={onClose}
      onSubmit={() => run(async () => {
        await api('POST', `/api/bookings/${booking.id}/payment`, { amountPaid: Number(amount), paidVia: via, family: family.on });
        refresh();
        toast(`${booking.guestName} paid ${rupees(Number(amount))}`);
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy} icon={Check}>Mark as paid</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <div className="space-y-4">
        <FamilySwitch family={family} />
        <AmountField price={price} value={amount} onChange={setTyped} autoFocus />
        <PaidBy value={via} amount={amount} note={payNote(booking)} onChange={setVia} />
      </div>
    </Dialog>
  );
}
