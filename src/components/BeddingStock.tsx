// How much bedding the event has, where it is, and who still has some.
import { useState, type ReactNode } from 'react';
import { BedDouble, Pencil } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { showNear } from '../../shared/dates';
import { beddingCount } from '../../shared/rules';
import type { Bedding, BeddingState, Booking } from '../../shared/types';
import { api } from '../lib/api';
import { refresh, useApi } from '../lib/data';
import { useCan } from '../lib/session';
import { beddingText } from './bookings';
import { toast } from './toast';
import { Button, Dialog, Empty, Loaded, Notice, PageHead, TextField, useAction } from './ui';

const KINDS = [['mattress', 'Mattresses'], ['pillow', 'Pillows'], ['blanket', 'Blankets']] as const;

export default function BeddingStock({ tabs }: { tabs: ReactNode }) {
  const state = useApi<BeddingState>('/api/bedding');
  const canEdit = useCan(ROUTES['PUT /api/settings']);
  const [editing, setEditing] = useState(false);
  return (
    <>
      <PageHead title="Services" note="Mattresses, pillows and blankets">
        {tabs}
        {canEdit && state.data && <Button icon={Pencil} onClick={() => setEditing(true)}>Set how many you have</Button>}
      </PageHead>
      <Loaded state={state}>{s => (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            {KINDS.map(([k, label]) => {
              const left = s.stock[k] - s.out[k] - s.missing[k];
              const counted = s.stock[k] > 0;
              return (
                <section key={k} className="card px-5 py-4" aria-label={label}>
                  <h2 className="text-[14px] font-normal text-muted">{label}</h2>
                  <p className={`text-[30px] leading-tight font-semibold tracking-tight ${counted && left < 0 ? 'text-red' : ''}`}>{counted ? left : s.out[k]}</p>
                  <p className="text-[14px] text-muted">{counted ? (left < 0 ? 'more given than you have' : `left of ${s.stock[k]}`) : 'with guests'}</p>
                  {counted && <div className="mt-3 h-2 overflow-hidden rounded-full bg-sunken">
                    <div className="h-full rounded-full bg-(--accent-fill)" style={{ width: `${Math.min(100, ((s.out[k] + s.missing[k]) / s.stock[k]) * 100)}%` }} />
                  </div>}
                  <p className="mt-2 text-[14px] text-muted">{counted && `${s.out[k]} with guests, `}{s.missing[k]} not returned</p>
                </section>
              );
            })}
          </div>
          <section className="card overflow-hidden">
            <div className="border-b border-line px-5 py-4">
              <h2 className="text-[21px]">Not returned <span className="font-normal text-muted">{s.guests.length || ''}</span></h2>
              <p className="mt-0.5 text-[14px] text-muted">Guests who left without giving everything back</p>
            </div>
            {s.guests.length ? <ul>{s.guests.map(b => <Owes key={b.id} booking={b} />)}</ul> : <Empty icon={BedDouble} title="Everything has come back" />}
          </section>
        </div>
      )}</Loaded>
      {editing && state.data && <StockDialog stock={state.data.stock} onClose={() => setEditing(false)} />}
    </>
  );
}

function Owes({ booking: b }: { booking: Booking }) {
  const { busy, error, run } = useAction();
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-5 py-3 last:border-0">
      <div className="min-w-0 flex-1 basis-52">
        <div className="font-semibold [overflow-wrap:anywhere]">{b.guestName}</div>
        <div>{beddingText(b.owes)}</div>
        <div className="text-[14px] text-muted">{[`Room ${b.roomNo}`, b.checkOut && `left ${showNear(b.checkOut)}`, b.contact].filter(Boolean).join(', ')}</div>
        {error && <div role="alert" className="text-[14px] text-red">{error}</div>}
      </div>
      <Button small busy={busy} aria-label={`${b.guestName} gave the bedding back`} onClick={() => run(async () => {
        await api('POST', `/api/bookings/${b.id}/bedding-back`);
        refresh();
        toast(`${beddingText(b.owes)} back from ${b.guestName}`);
      })}>Mark as returned</Button>
    </li>
  );
}

function StockDialog({ stock, onClose }: { stock: Bedding; onClose: () => void }) {
  const [form, setForm] = useState({ mattress: String(stock.mattress), pillow: String(stock.pillow), blanket: String(stock.blanket) });
  const { busy, error, run } = useAction();
  return (
    <Dialog title="How many do you have?" note="Count everything, also what guests have now" width={420} onClose={onClose}
      onSubmit={() => run(async () => {
        const value = { mattress: Number(form.mattress), pillow: Number(form.pillow), blanket: Number(form.blanket) };
        await api('PUT', '/api/settings', { key: 'bedding', value });
        refresh();
        toast(beddingCount(value) ? 'The bedding count is saved' : 'Bedding is no longer counted');
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy}>Save</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <div className="grid gap-4">
        {KINDS.map(([k, label]) => (
          <TextField key={k} label={label} type="number" inputMode="numeric" required min={0} max={100_000} step={1} value={form[k]} onChange={e => setForm(f => ({ ...f, [k]: e.target.value }))} />
        ))}
      </div>
    </Dialog>
  );
}
