// Prices and payments, wherever a guest or a room is shown.
import { useState } from 'react';
import { Check, IndianRupee } from 'lucide-react';
import { showDate } from '../../shared/dates';
import { amountDue, discountOf, rupees } from '../../shared/rules';
import type { Booking } from '../../shared/types';
import { api } from '../lib/api';
import { refresh } from '../lib/data';
import { toast } from './toast';
import { Button, Chip, Dialog, Field, Notice, Switch, useAction } from './ui';

/** "Paid ₹400" or "₹500 not paid"; nothing where there is no charge. */
export function PayChip({ booking: b }: { booking: Booking }) {
  if (b.paid) return <Chip tone="green" icon={Check}>Paid {rupees(b.amountPaid)}</Chip>;
  const due = amountDue(b);
  return due ? <Chip tone="amber" icon={IndianRupee}>{rupees(due)} not paid</Chip> : null;
}

/** The discount, and who took the money and when */
export const payLine = (b: Booking) => (b.paid
  ? [discountOf(b) > 0 && `${rupees(discountOf(b))} discount`, `${showDate(b.paidAt)}${b.paidBy ? ` by ${b.paidBy}` : ''}`].filter(Boolean).join(', ')
  : '');

/** What a form holds about a payment. The amount stays text while they type. */
export interface Pay { paid: boolean; amount: string }
export const NOT_PAID: Pay = { paid: false, amount: '' };
export const payBody = (p: Pay) => (p.paid ? { paid: true, amountPaid: Number(p.amount) } : { paid: false });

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
  if (amount === '') return 'What the guest really paid';
  const less = price - Number(amount);
  if (less > 0) return `${rupees(less)} discount on ${rupees(price)}`;
  return less < 0 ? `${rupees(-less)} more than the price` : 'The full price';
}

export const AmountField = ({ price, value, onChange, autoFocus }: { price: number; value: string; onChange: (v: string) => void; autoFocus?: boolean }) =>
  <MoneyField label="Amount received" value={value} onChange={onChange} hint={compare(price, value)} autoFocus={autoFocus} />;

/** "Has this guest paid?", with the amount they really paid. */
export function PaymentFields({ price, value, onChange }: { price: number; value: Pay; onChange: (p: Pay) => void }) {
  return (
    <div role="group" aria-label="Payment" className={`col-span-full space-y-3 rounded-[14px] border p-4 ${value.paid ? 'border-(--green)' : 'border-line'}`}>
      <Switch label="Payment received" hint={`${rupees(price)} for this guest’s stay`} checked={value.paid}
        onChange={paid => onChange({ paid, amount: paid ? String(price) : '' })} />
      {value.paid && <AmountField price={price} value={value.amount} onChange={amount => onChange({ paid: true, amount })} />}
    </div>
  );
}

export function PayDialog({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const [amount, setAmount] = useState(String(booking.price));
  const { busy, error, run } = useAction();
  return (
    <Dialog title={`Payment from ${booking.guestName}`} note={`Room ${booking.roomNo}, ${rupees(booking.price)} for the stay`} width={420} onClose={onClose}
      onSubmit={() => run(async () => {
        await api('POST', `/api/bookings/${booking.id}/payment`, { amountPaid: Number(amount) });
        refresh();
        toast(`${booking.guestName} paid ${rupees(Number(amount))}`);
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy} icon={Check}>Mark as paid</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <AmountField price={booking.price} value={amount} onChange={setAmount} autoFocus />
    </Dialog>
  );
}
