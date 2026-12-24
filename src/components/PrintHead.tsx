import { useEvent } from '../lib/session';

export default function PrintHead({ title, note }: { title: string; note?: string }) {
  const event = useEvent();
  return (
    <div className="print-only mb-4 text-center">
      <div style={{ fontSize: '16pt', fontWeight: 700 }}>{event?.name}</div>
      <div>{event?.place}</div>
      <div style={{ fontSize: '13pt', fontWeight: 600 }}>{title}</div>
      <div>{[note, `Printed ${new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' })}`].filter(Boolean).join(' · ')}</div>
    </div>
  );
}
