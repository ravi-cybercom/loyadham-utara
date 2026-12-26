// The buttons and the window for Excel files.
import { useState, type ReactNode } from 'react';
import { Download, FileSpreadsheet, FileUp } from 'lucide-react';
import type { ImportResult } from '../../shared/types';
import { api } from '../lib/api';
import { refresh } from '../lib/data';
import { guestInputs, readExcel, ROOM_INPUTS, saveExample, saveExcel, withBedding, type Sheet } from '../lib/excel';
import { useEvent } from '../lib/session';
import { useBadges } from './badge';
import { useBeddingKinds } from './bookings';
import { toast } from './toast';
import { Button, Dialog, Notice, Segments, Switch, useAction } from './ui';

/** Saves what the page shows, with every page of a long list. */
export function ExportButton({ name, sheets, disabled }: { name: string; sheets: () => Sheet[] | Promise<Sheet[]>; disabled?: boolean }) {
  const event = useEvent();
  const { busy, error, run } = useAction();
  return (
    <>
      <Button icon={Download} busy={busy} disabled={disabled} onClick={() => run(async () => saveExcel(`${event?.name} ${name}`, await sheets()))}>Excel</Button>
      {error && <span role="alert" className="text-[14px] text-red">{error}</span>}
    </>
  );
}

const KINDS = {
  rooms: { path: '/api/rooms/import', title: 'Add rooms from Excel', example: 'Example rooms' },
  guests: { path: '/api/bookings/import', title: 'Add guests from Excel', example: 'Example guests' },
};
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function ImportDialog({ kind, onClose }: { kind: keyof typeof KINDS; onClose: () => void }) {
  const { path, title, example } = KINDS[kind];
  const beddingKinds = useBeddingKinds();
  const badges = useBadges();
  const inputs = kind === 'rooms' ? ROOM_INPUTS : guestInputs(beddingKinds, badges);
  const one = kind === 'rooms' ? 'room' : 'guest';
  const [file, setFile] = useState('');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [update, setUpdate] = useState(false);
  const [arrival, setArrival] = useState<'Reservation' | 'Walk-In'>('Reservation');
  const [faults, setFaults] = useState<ImportResult['errors']>([]);
  const { busy, error, setError, run } = useAction();

  const choose = (chosen?: File) => {
    if (!chosen) return;
    setRows([]);
    setFaults([]);
    setFile(chosen.name);
    void run(async () => {
      const list = await readExcel(chosen, inputs);
      if (!list.length) setError('That file has no rows under its headings.');
      setRows(list);
    });
  };
  const send = () => run(async () => {
    setFaults([]);
    const done = await api<ImportResult>('POST', path, kind === 'rooms' ? { rows, update } : { rows: rows.map(withBedding), kind: arrival });
    if (done.errors.length) return setFaults(done.errors);
    refresh();
    toast([done.saved > 0 && `${many(done.saved, one)} added`, done.updated > 0 && `${many(done.updated, one)} changed`, done.skipped > 0 && `${many(done.skipped, one)} already here`].filter(Boolean).join(', '));
    onClose();
  });

  return (
    <Dialog title={title} width={560} onClose={onClose} onSubmit={rows.length ? send : undefined}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy} disabled={!rows.length}>{rows.length ? `Add ${many(rows.length, one)}` : 'Add'}</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <ol className="space-y-5">
        <Step n={1} title="Fill in the example file">
          <p className="mb-2 text-[14px] text-muted">{kind === 'rooms' ? 'One room on each row. Only the room number and beds must be filled in.' : 'One guest on each row. Only the room number, name and arrival day must be filled in. Give people the same word under Family to keep them together.'}</p>
          <Button small icon={FileSpreadsheet} onClick={() => run(() => saveExample(example, inputs))}>Get the example file</Button>
        </Step>
        <Step n={2} title="Choose your file">
          <label className="btn btn-quiet btn-small cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--accent)">
            <FileUp size={17} aria-hidden />{file ? 'Choose another file' : 'Choose a file'}
            <input type="file" className="sr-only" accept=".xlsx" onChange={e => { choose(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {file && <p className="mt-2 text-[14px] text-muted [overflow-wrap:anywhere]" aria-live="polite">{file}{rows.length > 0 && `: ${many(rows.length, one)}`}</p>}
        </Step>
        {rows.length > 0 && (
          <Step n={3} title={kind === 'rooms' ? 'Rooms that are already here' : 'When do they come?'}>
            {kind === 'rooms'
              ? <Switch label="Change them to match the file" hint={update ? 'Empty cells keep what the room has now' : 'Off: they stay as they are'} checked={update} onChange={setUpdate} />
              : <Segments label="When do they come?" value={arrival} onChange={setArrival} options={[{ value: 'Reservation', label: 'Later: reserve beds' }, { value: 'Walk-In', label: 'They are here now' }]} />}
          </Step>
        )}
      </ol>
      {faults.length > 0 && (
        <div role="alert" className="mt-5 rounded-[14px] border border-(--red) p-4">
          <p className="font-semibold">Nothing was added. Please correct {faults.length === 1 ? 'this row' : `these ${faults.length} rows`} in the file, then choose it again.</p>
          <ul className="mt-2 max-h-52 space-y-1 overflow-y-auto text-[14px]">
            {faults.map(f => <li key={f.row}><strong>Row {f.row}</strong>: {f.message}</li>)}
          </ul>
        </div>
      )}
    </Dialog>
  );
}

const Step = ({ n, title, children }: { n: number; title: string; children: ReactNode }) => (
  <li className="flex gap-3">
    <span aria-hidden className="grid size-7 flex-none place-items-center rounded-full bg-sunken text-[14px] font-semibold">{n}</span>
    <div className="min-w-0 flex-1"><h3 className="mb-1.5 text-[16px]">{title}</h3>{children}</div>
  </li>
);
