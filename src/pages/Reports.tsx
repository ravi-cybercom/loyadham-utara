import { useState, type ReactNode } from 'react';
import { BarChart3, IndianRupee, Printer } from 'lucide-react';
import { addDays, showDate, showDay, today } from '../../shared/dates';
import { rupees } from '../../shared/rules';
import type { Coming, GenderCount, Money, Report, RoomWithCounts } from '../../shared/types';
import { ExportButton } from '../components/excel';
import PrintHead from '../components/PrintHead';
import { DateField, Filter } from '../components/fields';
import { Button, Empty, IconButton, Loaded, PageHead, Scroll, Stat, TextField } from '../components/ui';
import { query, useApi, useDebounced } from '../lib/data';
import { reportSheets } from '../lib/excel';
import { print } from '../lib/print';
import { useEvent } from '../lib/session';

export default function Reports() {
  const event = useEvent()!;
  // The whole event so far, but no more than the year that one report may cover
  const [to, setTo] = useState(() => (event.endDate < today() ? event.endDate : event.startDate > today() ? event.startDate : today()));
  const [from, setFrom] = useState(() => (event.startDate > addDays(to, -366) ? event.startDate : addDays(to, -366)));
  const [dorm, setDorm] = useState('');
  const [city, setCity] = useState('');
  const rooms = useApi<RoomWithCounts[]>('/api/rooms').data ?? [];
  const dorms = [...new Set(rooms.map(r => r.dormName).filter(Boolean))];
  const state = useApi<Report>(`/api/reports${query({ from, to, dorm, city: useDebounced(city.trim()) })}`);
  const range = `${showDate(from)} to ${showDate(to)}${dorm ? `, ${dorm}` : ''}${city ? `, ${city}` : ''}`;

  return (
    <>
      <PageHead title="Reports" note="Arrivals, departures and payments between two dates">
        {state.data && <ExportButton name="report" sheets={() => reportSheets(state.data!)} />}
        <Button icon={Printer} onClick={() => print()}>Print all</Button>
      </PageHead>
      <PrintHead title="Arrivals, departures and payments" note={range} />
      <div className="no-print mb-5 grid grid-cols-2 items-end gap-3 md:grid-cols-4">
        <DateField label="From" required max={to} value={from} onChange={v => v && setFrom(v)} />
        <DateField label="To" required min={from} value={to} onChange={v => v && setTo(v)} />
        <Filter label="Building" all="All buildings" value={dorm} options={dorms} onChange={setDorm} />
        <TextField label="City" placeholder="All cities" value={city} onChange={e => setCity(e.target.value)} />
      </div>
      <Loaded state={state}>{r => (
        <div className="space-y-5">
          <div className="no-print grid grid-cols-2 gap-3 sm:grid-cols-3 [&>:last-child]:max-sm:col-span-2">
            <Stat label="Checked in" value={r.totals.checkIns} />
            <Stat label="Checked out" value={r.totals.checkOuts} />
            <Stat label="Reserved, still to arrive" value={r.totals.pending} note="on any date" />
          </div>
          <Part id="payments" title="Payments">
            {r.money.payments + r.money.unpaid > 0 ? <>
              <dl className="grid grid-cols-2 gap-px border-b border-line bg-line text-center md:grid-cols-5 [&>:first-child]:max-md:col-span-2">
                {([['Total paid', r.money.collected], ['Cash', r.money.cash], ['UPI', r.money.upi], ['Discount given', r.money.discount], ['Still to receive', r.money.due]] as const).map(([label, n]) => (
                  <div key={label} className="flex min-w-0 flex-col-reverse bg-card px-2 py-4"><dt className="text-[14px] text-muted">{label}</dt><dd className="text-[22px] font-semibold sm:text-[26px]">{rupees(n)}</dd></div>
                ))}
              </dl>
              <h3 className="px-5 pt-4 pb-1 text-[16px] max-sm:px-3">Still to receive</h3>
              {r.money.due ? (
                <Scroll label="Still to receive">
                  <table className="table table-cards">
                    <thead><tr><th>When</th><th className="num">Guests</th><th className="num">Still to receive</th><th className="num">Paid so far</th><th className="num">Price</th><th className="num">Paid a part</th></tr></thead>
                    <tbody>{r.money.coming.filter(c => c.guests).map(c => <tr key={c.status}><td className="lead"><div><span className="font-semibold">{COMING[c.status][0]}</span><span className="block text-[13px] text-muted">{COMING[c.status][1]}</span></div></td><ComingCells of={c} /></tr>)}</tbody>
                    <tfoot><tr className="font-semibold total-row"><td className="lead">Total</td><ComingCells of={r.money.coming.reduce((a, c) => ({ ...a, guests: a.guests + c.guests, part: a.part + c.part, price: a.price + c.price, paid: a.paid + c.paid, due: a.due + c.due }))} /></tr></tfoot>
                  </table>
                </Scroll>
              ) : <p className="px-5 pb-4 text-muted">Everyone has paid</p>}
              <h3 className="border-t border-line px-5 pt-4 pb-1 text-[16px] max-sm:px-3">By building</h3>
              <Scroll label="Payments by building">
                <table className="table table-cards">
                  <thead><tr><th>Building</th><th className="num">Guests paid</th><th className="num">Total paid</th><th className="num">Cash</th><th className="num">UPI</th><th className="num">Discount</th><th className="num">Guests who owe</th><th className="num">Still to receive</th></tr></thead>
                  <tbody>{r.money.buildings.map(b => <tr key={b.name}><td className="lead font-semibold">{b.name}</td><MoneyCells of={b} /></tr>)}</tbody>
                  <tfoot><tr className="font-semibold total-row"><td className="lead">Total</td><MoneyCells of={r.money} /></tr></tfoot>
                </table>
              </Scroll>
              <p className="border-t border-line px-5 py-3 text-[14px] text-muted">Total paid and discounts are for these dates. Still to receive counts every guest who owes, from any date.{r.money.collected > r.money.cash + r.money.upi && ` For ${rupees(r.money.collected - r.money.cash - r.money.upi)} nobody noted cash or UPI.`}</p>
            </> : <Empty icon={IndianRupee} title="No payments in these dates">Payments show here once a room has a price. Set it on the Rooms page.</Empty>}
          </Part>
          <Part id="traffic" title="Each day"><DailyChart daily={r.daily} /></Part>
          <Part id="cities" title="By city">
            {r.cities.length ? (
              <Scroll label="By city">
                <table className="table">
                  <thead>
                    <tr><th rowSpan={2}>City</th><Group>Checked in</Group><Group>Checked out</Group></tr>
                    <tr><Heads /><Heads /></tr>
                  </thead>
                  <tbody>{r.cities.map(c => <tr key={c.city}><td className="font-semibold">{c.city}</td><Counts of={c.checkIns} /><Counts of={c.checkOuts} /></tr>)}</tbody>
                  <tfoot><tr className="font-semibold total-row"><td>Total</td><Counts of={sum(r.cities.map(c => c.checkIns))} /><Counts of={sum(r.cities.map(c => c.checkOuts))} /></tr></tfoot>
                </table>
              </Scroll>
            ) : <Empty icon={BarChart3} title="No one came or left in these dates" />}
          </Part>
          <Part id="pending" title="Reservations still to arrive">
            {r.pending.length ? (
              <Scroll label="Reservations by city">
                <table className="table">
                  <thead><tr><th>City</th><Heads /></tr></thead>
                  <tbody>{r.pending.map(c => <tr key={c.city}><td className="font-semibold">{c.city}</td><Counts of={c} /></tr>)}</tbody>
                  <tfoot><tr className="font-semibold total-row"><td>Total</td><Counts of={sum(r.pending)} /></tr></tfoot>
                </table>
              </Scroll>
            ) : <Empty icon={BarChart3} title="No reservations are waiting" />}
          </Part>
          <Part id="days" title="Day by day">
            <Scroll label="Day by day" className="max-h-[480px] print:max-h-none">
              <table className="table">
                <thead className="sticky top-0 bg-card"><tr><th>Date</th><th className="num">Checked in</th><th className="num">Checked out</th>{r.money.payments > 0 && <><th className="num">Received</th><th className="num">Cash</th><th className="num">UPI</th></>}</tr></thead>
                <tbody>{[...r.daily].reverse().map(d => <tr key={d.date}><td>{showDate(d.date)}</td><td className="num">{d.checkIns || '–'}</td><td className="num">{d.checkOuts || '–'}</td>{r.money.payments > 0 && [d.collected, d.cash, d.upi].map((n, i) => <td key={i} className="num">{n ? rupees(n) : '–'}</td>)}</tr>)}</tbody>
                <tfoot><tr className="font-semibold total-row"><td>Total</td><td className="num">{r.totals.checkIns}</td><td className="num">{r.totals.checkOuts}</td>{r.money.payments > 0 && [r.money.collected, r.money.cash, r.money.upi].map((n, i) => <td key={i} className="num">{rupees(n)}</td>)}</tr></tfoot>
              </table>
            </Scroll>
          </Part>
        </div>
      )}</Loaded>
    </>
  );
}

const Part = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section className="card overflow-hidden" data-part={id}>
    <div className="flex items-center justify-between border-b border-line py-2 pr-3 pl-5">
      <h2 className="text-[21px]">{title}</h2>
      <IconButton icon={Printer} label={`Print “${title}”`} onClick={() => print(id)} className="no-print" />
    </div>
    {children}
  </section>
);

const MoneyCells = ({ of: m }: { of: Money }) => <>
  <td data-label="Guests paid" className="num">{m.payments || '–'}</td><td data-label="Total paid" className="num">{m.collected ? rupees(m.collected) : '–'}</td><td data-label="Cash" className="num">{m.cash ? rupees(m.cash) : '–'}</td><td data-label="UPI" className="num">{m.upi ? rupees(m.upi) : '–'}</td><td data-label="Discount" className="num">{m.discount ? rupees(m.discount) : '–'}</td>
  <td data-label="Guests who owe" className="num">{m.unpaid || '–'}</td><td data-label="Still to receive" className="num">{m.due ? rupees(m.due) : '–'}</td>
</>;

const COMING = {
  'Checked In': ['At check-out', 'Guests staying now'], Reserved: ['On arrival or later', 'Reservations'], 'Checked Out': ['After check-out', 'Left without paying it all'],
} as const;
const ComingCells = ({ of: c }: { of: Coming }) => <>
  <td data-label="Guests" className="num">{c.guests}</td><td data-label="Still to receive" className="num font-semibold">{rupees(c.due)}</td><td data-label="Paid so far" className="num">{c.paid ? rupees(c.paid) : '–'}</td><td data-label="Price" className="num">{rupees(c.price)}</td><td data-label="Paid a part" className="num">{c.part || '–'}</td>
</>;

const sum = (list: GenderCount[]) => list.reduce(
  (a, c) => ({ male: a.male + c.male, female: a.female + c.female, other: a.other + c.other, total: a.total + c.total }),
  { male: 0, female: 0, other: 0, total: 0 });
const Group = ({ children }: { children: string }) => <th colSpan={4} scope="colgroup" className="!text-center">{children}</th>;
const Heads = () => <><th className="num">Male</th><th className="num">Female</th><th className="num">Other</th><th className="num">Total</th></>;
const Counts = ({ of: c }: { of: GenderCount }) => <>
  <td className="num">{c.male || '–'}</td><td className="num">{c.female || '–'}</td><td className="num">{c.other || '–'}</td><td className="num font-semibold">{c.total}</td>
</>;

/** Two thin bars a day on one shared scale. The table under it holds the same numbers. */
function DailyChart({ daily }: { daily: Report['daily'] }) {
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(1, ...daily.map(d => Math.max(d.checkIns, d.checkOuts)));
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(s => top / s <= 4) ?? 1000;
  const max = Math.ceil(top / step) * step;
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const every = Math.ceil(daily.length / 5);
  const day = at !== null ? daily[at] : null;
  const wide = daily.length > 62;

  return (
    <div className="p-5">
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[14px]" aria-hidden>
        <span className="flex items-center gap-2"><i className="size-3 rounded-[3px] bg-(--chart-in)" />Checked in{day && <strong>{day.checkIns}</strong>}</span>
        <span className="flex items-center gap-2"><i className="size-3 rounded-[3px] bg-(--chart-out)" />Checked out{day && <strong>{day.checkOuts}</strong>}</span>
        <span className="text-muted">{day ? showDate(day.date) : 'Point at a day for its numbers'}</span>
      </div>
      <div className="flex gap-2" role="img" aria-label={`Bars for ${daily.length} days, the busiest with ${top}. The table “Day by day” has every number.`}>
        <div className="relative h-52 w-7 flex-none text-right text-[12px] text-muted">
          {ticks.map(t => <span key={t} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${(t / max) * 100}%` }}>{t}</span>)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-52" onMouseLeave={() => setAt(null)}>
            {ticks.map(t => <div key={t} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(t / max) * 100}%` }} />)}
            <div className="absolute inset-0 flex items-stretch">
              {daily.map((d, i) => (
                <div key={d.date} className={`flex min-w-0 flex-1 items-end justify-center gap-[2px] ${at === i ? 'bg-sunken' : ''}`} onMouseEnter={() => setAt(i)} onTouchStart={() => setAt(i)}>
                  {([['checkIns', '--chart-in'], ['checkOuts', '--chart-out']] as const).map(([k, color]) => (
                    <span key={k} className="w-[38%] max-w-3 rounded-t-[4px]" style={{ height: `${(d[k] / max) * 100}%`, background: `var(${color})`, borderRadius: wide ? 0 : undefined }} />
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-1.5 flex text-[12px] text-muted">
            {daily.map((d, i) => <span key={d.date} className="relative h-4 min-w-0 flex-1">{i % every === 0 && (i === 0 || daily.length - i > every * 0.7) && <span className="absolute left-0 whitespace-nowrap">{showDay(d.date)}</span>}</span>)}
          </div>
        </div>
      </div>
    </div>
  );
}
