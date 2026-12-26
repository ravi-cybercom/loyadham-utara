// How much bedding the event has, where it is, and who still has some.
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BedDouble, Pencil, Plus, Trash2 } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { showDate, showNear, today } from '../../shared/dates';
import { beddingCount, beddingText, stockOf, withOwn } from '../../shared/rules';
import type { Bedding, BeddingLot, BeddingState, Booking, Settings } from '../../shared/types';
import { api } from '../lib/api';
import { refresh, useApi } from '../lib/data';
import { useCan } from '../lib/session';
import { DateField } from './fields';
import { toast } from './toast';
import { Button, Confirm, Count, Dialog, Empty, IconButton, Loaded, Notice, PageHead, Scroll, TextField, useAction } from './ui';

const lotName = (i: number) => (i ? `Lot ${i + 1}` : 'First stock');

export default function BeddingStock({ tabs }: { tabs: ReactNode }) {
  const state = useApi<BeddingState>('/api/bedding');
  const canEdit = useCan(ROUTES['POST /api/bedding']);
  const [editing, setEditing] = useState<BeddingLot | 'new' | null>(null);
  const [deleting, setDeleting] = useState<BeddingLot | null>(null);
  const settings = useApi<Settings>('/api/settings').data;
  const canSet = useCan(ROUTES['PUT /api/settings']);
  // A kind that left the list still shows while guests have some of it
  const kinds = settings?.beddingKinds ?? [];
  const shown = withOwn(kinds, state.data?.out ?? {}, state.data?.missing ?? {});
  const lots = (state.data?.lots ?? []).filter(l => shown.some(k => l.items[k]));
  return (
    <>
      <PageHead title="Services" note={shown.length ? 'What guests have, and what is left to give' : undefined}>
        {tabs}
        {canEdit && state.data && kinds.length > 0 && <Button edits look="main" icon={Plus} onClick={() => setEditing('new')}>Add stock</Button>}
      </PageHead>
      <Loaded state={state}>{s => settings && (!shown.length ? (
        <div className="card">
          <Empty icon={BedDouble} title="No bedding for this event">
            {canSet ? <>Add what you give guests, like mattresses or pillows, in <Link className="link" to="/settings">Settings</Link>.</> : 'An Owner or Editor can add it in Settings.'}
          </Empty>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            {shown.map(k => {
              const [stock, out, missing] = [s.stock[k] ?? 0, s.out[k] ?? 0, s.missing[k] ?? 0];
              const left = stock - out - missing;
              const counted = stock > 0;
              return (
                <section key={k} className="card px-5 py-4" aria-label={k}>
                  <h2 className="text-[14px] font-normal text-muted [overflow-wrap:anywhere]">{k}</h2>
                  <p className={`text-[30px] leading-tight font-semibold tracking-tight ${counted && left < 0 ? 'text-red' : ''}`}>{counted ? left : out}</p>
                  <p className="text-[14px] text-muted">{counted ? (left < 0 ? 'more given than you have' : `left of ${stock}`) : 'with guests'}</p>
                  {counted && <div className="mt-3 h-2 overflow-hidden rounded-full bg-sunken">
                    <div className="h-full rounded-full bg-(--accent-fill)" style={{ width: `${Math.min(100, ((out + missing) / stock) * 100)}%` }} />
                  </div>}
                  <p className="mt-2 text-[14px] text-muted">{counted && `${out} with guests, `}{missing} not returned</p>
                </section>
              );
            })}
          </div>
          <section className="card overflow-hidden">
            <div className="border-b border-line px-5 py-4">
              <h2 className="text-[21px]">Stock added {lots.length > 0 && <Count n={lots.length} />}</h2>
              <p className="mt-0.5 text-[14px] text-muted">What you had at first, and each time more came in</p>
            </div>
            {lots.length
              ? <Lots kinds={shown} lots={lots} onEdit={canEdit ? setEditing : undefined} onDelete={setDeleting} />
              : <Empty icon={BedDouble} title="No stock added yet">Add what you have now. When more comes, add it as the next lot.</Empty>}
          </section>
          <section className="card overflow-hidden">
            <div className="border-b border-line px-5 py-4">
              <h2 className="text-[21px]">Not returned {s.guests.length > 0 && <Count n={s.guests.length} />}</h2>
              <p className="mt-0.5 text-[14px] text-muted">Guests who left without giving everything back</p>
            </div>
            {s.guests.length ? <ul>{s.guests.map(b => <Owes key={b.id} booking={b} kinds={kinds} />)}</ul> : <Empty icon={BedDouble} title="Everything has come back" />}
          </section>
        </div>
      ))}</Loaded>
      {editing && <LotDialog kinds={shown} lot={editing === 'new' ? undefined : editing} others={stockOf(lots.filter(l => editing === 'new' || l.id !== editing.id))} onClose={() => setEditing(null)} />}
      {deleting && (
        <Confirm title={`Delete ${lotName(lots.findIndex(l => l.id === deleting.id))}?`} action="Delete stock" look="danger" onClose={() => setDeleting(null)} onConfirm={async () => {
          await api('DELETE', `/api/bedding/${deleting.id}`);
          refresh();
          toast('The stock is deleted');
        }}>{`This takes ${beddingText(deleting.items, kinds)} off your stock.`}</Confirm>
      )}
    </>
  );
}

function Owes({ booking: b, kinds }: { booking: Booking; kinds: string[] }) {
  const { busy, error, run } = useAction();
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-5 py-3 last:border-0">
      <div className="min-w-0 flex-1 basis-52">
        <div className="font-semibold [overflow-wrap:anywhere]">{b.guestName}</div>
        <div>{beddingText(b.owes, kinds)}</div>
        <div className="text-[14px] text-muted">{[`Room ${b.roomNo}`, b.checkOut && `left ${showNear(b.checkOut)}`, b.contact].filter(Boolean).join(', ')}</div>
        {error && <div role="alert" className="text-[14px] text-red">{error}</div>}
      </div>
      <Button edits small busy={busy} onClick={() => run(async () => {
        await api('POST', `/api/bookings/${b.id}/bedding-back`);
        refresh();
        toast(`${beddingText(b.owes, kinds)} back from ${b.guestName}`);
      })}>Mark as returned<span className="sr-only">: {b.guestName}</span></Button>
    </li>
  );
}

/** Every lot that came in, with what there was in all after it. */
function Lots({ kinds, lots, onEdit, onDelete }: { kinds: string[]; lots: BeddingLot[]; onEdit?: (l: BeddingLot) => void; onDelete: (l: BeddingLot) => void }) {
  const rows = lots.map((l, i) => ({ l, name: lotName(i), after: stockOf(lots.slice(0, i + 1)) }));
  const total = stockOf(lots);
  return (
    <Scroll label="Stock added">
    <table className="table table-cards">
      <thead><tr><th>Stock</th>{kinds.map(k => <th key={k} className="num">{k}</th>)}<th>Note</th>{onEdit && <th><span className="sr-only">Actions</span></th>}</tr></thead>
      <tbody>
        {rows.map(({ l, name, after }) => (
          <tr key={l.id}>
            <td className="lead"><div><div className="font-semibold">{name}</div><div className="text-[13px] font-normal text-muted">{showDate(l.date)}</div></div></td>
            {kinds.map(k => (
              <td key={k} data-label={k} className="num">{l.items[k] ? <div><span className="font-semibold">+{l.items[k]}</span><div className="text-[13px] text-muted">{after[k]} in all</div></div> : <span className="text-muted">–</span>}</td>
            ))}
            <td data-label="Note" className="[overflow-wrap:anywhere]">{l.note || <span className="text-muted">–</span>}</td>
            {onEdit && <td className="actions">
              <IconButton edits icon={Pencil} label={`Edit ${name}`} onClick={() => onEdit(l)} />
              <IconButton edits icon={Trash2} label={`Delete ${name}`} onClick={() => onDelete(l)} />
            </td>}
          </tr>
        ))}
      </tbody>
      <tfoot><tr className="font-semibold total-row"><td className="lead">Total</td>{kinds.map(k => <td key={k} data-label={k} className="num">{total[k] ?? 0}</td>)}<td className="max-md:!hidden" />{onEdit && <td className="max-md:!hidden" />}</tr></tfoot>
    </table>
    </Scroll>
  );
}

function LotDialog({ kinds, lot, others, onClose }: { kinds: string[]; lot?: BeddingLot; /** the stock without this lot */ others: Bedding; onClose: () => void }) {
  const [form, setForm] = useState({ date: lot?.date ?? today(), note: lot?.note ?? '' });
  const [counts, setCounts] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(lot?.items ?? {}).map(([k, n]) => [k, String(n)])));
  const { busy, error, run } = useAction();
  return (
    <Dialog title={lot ? 'Edit stock' : 'Add stock'} note={beddingCount(others) ? 'Only what came in this time. It is added to what you have.' : 'Everything you have now, also what guests have'} width={440} onClose={onClose}
      onSubmit={() => run(async () => {
        // Also what this lot has of a kind that is no longer shown
        const items = Object.fromEntries(Object.entries(counts).map(([k, n]) => [k, Number(n)]));
        const body = { ...form, items };
        await api(lot ? 'PUT' : 'POST', lot ? `/api/bedding/${lot.id}` : '/api/bedding', body);
        refresh();
        toast(lot ? 'The stock is updated' : `${beddingText(items, kinds)} added`);
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy}>{lot ? 'Save changes' : 'Add stock'}</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <div className="grid gap-4">
        <DateField label="Came in on" required max={today()} value={form.date} onChange={date => setForm(f => ({ ...f, date }))} />
        <div className="grid grid-cols-3 gap-3">
          {kinds.map(k => (
            <TextField key={k} label={k} type="number" inputMode="numeric" min={0} max={100_000} step={1} placeholder="0" value={counts[k] ?? ''} onChange={e => setCounts(c => ({ ...c, [k]: e.target.value }))}
              hint={<span aria-live="polite">{(others[k] ?? 0) + Number(counts[k] ?? 0)} in all</span>} />
          ))}
        </div>
        <TextField label="Note (optional)" maxLength={100} value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} />
      </div>
    </Dialog>
  );
}
