// Saving everything in an event as one Excel file, and the note that it's time to.
import { Download, HardDriveDownload } from 'lucide-react';
import { showNear } from '../../shared/dates';
import type { Backup, Dashboard, EventInfo } from '../../shared/types';
import { api } from '../lib/api';
import { refresh } from '../lib/data';
import { backupSheets, saveExcel } from '../lib/excel';
import { useEvent } from '../lib/session';
import { toast } from './toast';
import { Button, useAction } from './ui';

/** Everything in the event as one Excel file, to keep. */
export function BackupButton({ event, label = 'Backup' }: { event: Pick<EventInfo, 'id' | 'name'>; label?: string }) {
  const { busy, error, run } = useAction();
  return <>
    <Button small icon={Download} busy={busy} onClick={() => run(async () => {
      await saveExcel(`${event.name} backup`, backupSheets(await api<Backup>('GET', `/api/events/${event.id}/backup`)));
      toast(`The backup of ${event.name} is in your downloads`);
      refresh();
    })}>{label}<span className="sr-only">: {event.name}</span></Button>
    {error && <span role="alert" className="w-full text-[14px] text-red">{error}</span>}
  </>;
}

/** For Owners, on Today: a week of changes that no backup has yet */
export function BackupNote({ backup: { last, due } }: { backup: Dashboard['backup'] }) {
  const event = useEvent();
  if (!due || !event) return null;
  return (
    <section aria-label="Backup" className="card mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3.5">
      <HardDriveDownload size={20} className="flex-none text-(--accent)" aria-hidden />
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-semibold">{last ? 'It’s time for a new backup' : 'This event has no backup yet'}</p>
        <p className="text-[14px] text-muted">{last ? `The last one is from ${showNear(last)}. A new one keeps everything since then too.` : 'One Excel file keeps its guests, rooms and payments safe with you.'}</p>
      </div>
      <BackupButton event={event} label="Save a backup" />
    </section>
  );
}
