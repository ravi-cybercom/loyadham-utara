// How much bedding the event has, where it is, and who still has some.
import { useState, type ReactNode } from 'react';
import { BedDouble, Pencil, Plus, Trash2 } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { showDate, showNear, today } from '../../shared/dates';
import { beddingCount, beddingText, stockOf } from '../../shared/rules';
import type { Bedding, BeddingLot, BeddingState, Booking } from '../../shared/types';
import { api } from '../lib/api';
import { refresh, useApi } from '../lib/data';
import { useCan } from '../lib/session';
import { DateField } from './fields';
import { toast } from './toast';
import { Button, Confirm, Count, Dialog, Empty, IconButton, Loaded, Notice, PageHead, TextField, useAction } from './ui';

const KINDS = [['mattress', 'Mattresses'], ['pillow', 'Pillows'], ['blanket', 'Blankets']] as const;

const lotName = (i: number) => (i ? `Lot ${i + 1}` : 'First stock');

export default function BeddingStock({ tabs }: { tabs: ReactNode }) {
  const state = useApi<BeddingState>('/api/bedding');
  const canEdit = useCan(ROUTES['POST /api/bedding']);
  const [editing, setEditing] = useState<BeddingLot | 'new' | null>(null);
  const [deleting, setDeleting] = useState<BeddingLot | null>(null);
  const lots = state.data?.lots ?? [];
  return (
    <>
      <PageHead title="Services" note="Mattresses, pillows and blankets">
        {tabs}
        {canEdit && state.data && <Button look="main" icon={Plus} onClick={() => setEditing('new')}>Add stock</Button>}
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
              <h2 className="text-[21px]">Stock added {s.lots.length > 0 && <Count n={s.lots.length} />}</h2>
              <p className="mt-0.5 text-[14px] text-muted">What you had at first, and each time more came in</p>
            </div>
            {s.lots.length
              ? <Lots lots={s.lots} onEdit={canEdit ? setEditing : undefined} onDelete={setDeleting} />
              : <Empty icon={BedDouble} title="No stock added yet">Add what you have now. When more comes, add it as the next lot.</Empty>}
          </section>
          <section className="card overflow-hidden">
            <div className="border-b border-line px-5 py-4">
              <h2 className="text-[21px]">Not returned {s.guests.length > 0 && <Count n={s.guests.length} />}</h2>
              <p className="mt-0.5 text-[14px] text-muted">Guests who left without giving everything back</p>
            </div>
            {s.guests.length ? <ul>{s.guests.map(b => <Owes key={b.id} booking={b} />)}</ul> : <Empty icon={BedDouble} title="Everything has come back" />}
          </section>
        </div>
      )}</Loaded>
      {editing && <LotDialog lot={editing === 'new' ? undefined : editing} others={stockOf(lots.filter(l => editing === 'new' || l.id !== editing.id))} onClose={() => setEditing(null)} />}
      {deleting && (
        <Confirm title={`Delete ${lotName(lots.findIndex(l => l.id === deleting.id))}?`} action="Delete stock" look="danger" onClose={() => setDeleting(null)} onConfirm={async () => {
          await api('DELETE', `/api/bedding/${deleting.id}`);
          refresh();
          toast('The stock is deleted');
        }}>{`This takes ${beddingText(deleting)} off your stock.`}</Confirm>
      )}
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
      <Button small busy={busy} onClick={() => run(async () => {
        await api('POST', `/api/bookings/${b.id}/bedding-back`);
        refresh();
        toast(`${beddingText(b.owes)} back from ${b.guestName}`);
      })}>Mark as returned<span className="sr-only">: {b.guestName}</span></Button>
    </li>
  );
}

/** Every lot that came in, with what there was in all after it. */
function Lots({ lots, onEdit, onDelete }: { lots: BeddingLot[]; onEdit?: (l: BeddingLot) => void; onDelete: (l: BeddingLot) => void }) {
  const rows = lots.map((l, i) => ({ l, name: lotName(i), after: stockOf(lots.slice(0, i + 1)) }));
  return (
    <table className="table table-cards">
      <thead><tr><th>Stock</th>{KINDS.map(([k, label]) => <th key={k} className="num">{label}</th>)}<th>Note</th>{onEdit && <th><span className="sr-only">Actions</span></th>}</tr></thead>
      <tbody>
        {rows.map(({ l, name, after }) => (
          <tr key={l.id}>
            <td className="lead"><div><div className="font-semibold">{name}</div><div className="text-[13px] font-normal text-muted">{showDate(l.date)}</div></div></td>
            {KINDS.map(([k, label]) => (
              <td key={k} data-label={label} className="num">{l[k] ? <div><span className="font-semibold">+{l[k]}</span><div className="text-[13px] text-muted">{after[k]} in all</div></div> : <span className="text-muted">–</span>}</td>
            ))}
            <td data-label="Note" className="[overflow-wrap:anywhere]">{l.note || <span className="text-muted">–</span>}</td>
            {onEdit && <td className="actions">
              <IconButton icon={Pencil} label={`Edit ${name}`} onClick={() => onEdit(l)} />
              <IconButton icon={Trash2} label={`Delete ${name}`} onClick={() => onDelete(l)} />
            </td>}
          </tr>
        ))}
      </tbody>
      <tfoot><tr className="font-semibold total-row"><td className="lead">Total</td>{KINDS.map(([k, label]) => <td key={k} data-label={label} className="num">{stockOf(lots)[k]}</td>)}<td className="max-md:!hidden" />{onEdit && <td className="max-md:!hidden" />}</tr></tfoot>
    </table>
  );
}

function LotDialog({ lot, others, onClose }: { lot?: BeddingLot; /** the stock without this lot */ others: Bedding; onClose: () => void }) {
  const amount = (n?: number) => (n ? String(n) : '');
  const [form, setForm] = useState({ date: lot?.date ?? today(), note: lot?.note ?? '', mattress: amount(lot?.mattress), pillow: amount(lot?.pillow), blanket: amount(lot?.blanket) });
  const { busy, error, run } = useAction();
  return (
    <Dialog title={lot ? 'Edit stock' : 'Add stock'} note={beddingCount(others) ? 'Only what came in this time. It is added to what you have.' : 'Everything you have now, also what guests have'} width={440} onClose={onClose}
      onSubmit={() => run(async () => {
        const body = { ...form, mattress: Number(form.mattress), pillow: Number(form.pillow), blanket: Number(form.blanket) };
        await api(lot ? 'PUT' : 'POST', lot ? `/api/bedding/${lot.id}` : '/api/bedding', body);
        refresh();
        toast(lot ? 'The stock is updated' : `${beddingText(body)} added`);
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy}>{lot ? 'Save changes' : 'Add stock'}</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <div className="grid gap-4">
        <DateField label="Came in on" required max={today()} value={form.date} onChange={date => setForm(f => ({ ...f, date }))} />
        <div className="grid grid-cols-3 gap-3">
          {KINDS.map(([k, label]) => (
            <TextField key={k} label={label} type="number" inputMode="numeric" min={0} max={100_000} step={1} placeholder="0" value={form[k]} onChange={e => setForm(f => ({ ...f, [k]: e.target.value }))}
              hint={<span aria-live="polite">{others[k] + Number(form[k])} in all</span>} />
          ))}
        </div>
        <TextField label="Note (optional)" maxLength={100} value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} />
      </div>
    </Dialog>
  );
}
