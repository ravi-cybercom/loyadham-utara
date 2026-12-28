// Scanning a guest's pass at the desk, and what comes next for that guest.
import { useEffect, useRef, useState } from 'react';
import { ImageUp, ScanLine } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { today } from '../../shared/dates';
import type { Booking } from '../../shared/types';
import { useApi } from '../lib/data';
import { readPass } from '../lib/pass';
import { useCan } from '../lib/session';
import { CheckInDialog, GuestRow, type Move } from './bookings';
import { BookingChip, Button, Dialog, Loaded, Notice } from './ui';

type Reader = (typeof import('jsqr'))['default'];
const NOT_A_PASS = 'That code isn’t a guest pass';

/** Looks for a code in a picture, or in what the camera sees now. */
function look(read: Reader, canvas: HTMLCanvasElement, from: CanvasImageSource, width: number, height: number, most: number) {
  const small = Math.min(1, most / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * small));
  canvas.height = Math.max(1, Math.round(height * small));
  const draw = canvas.getContext('2d', { willReadFrequently: true })!;
  draw.drawImage(from, 0, 0, canvas.width, canvas.height);
  return read(draw.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data;
}

const noCamera = (e: unknown) => {
  const name = e instanceof Error ? e.name : '';
  if (name === 'NotAllowedError') return 'The camera is blocked for this site. Allow it in your browser’s settings, or choose a picture of the pass.';
  if (name === 'NotReadableError') return 'Another app is using the camera. Close it and try again, or choose a picture of the pass.';
  return 'No camera was found. Choose a picture of the pass instead.';
};

export function ScanDialog({ onFound, onClose }: { onFound: (id: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const found = useRef(onFound);
  useEffect(() => { found.current = onFound; });
  const [state, setState] = useState<'starting' | 'on' | 'off'>('starting');
  const [error, setError] = useState('');

  useEffect(() => {
    let stream: MediaStream | undefined;
    let timer = 0;
    let closed = false;
    const canvas = document.createElement('canvas');
    const start = async () => {
      const { default: read } = await import('jsqr');
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
      const el = video.current;
      if (closed || !el) return stream.getTracks().forEach(x => x.stop());
      el.srcObject = stream;
      await el.play();
      setState('on');
      const next = () => {
        if (closed) return;
        const text = el.videoWidth ? look(read, canvas, el, el.videoWidth, el.videoHeight, 800) : undefined;
        const id = text && readPass(text);
        if (id) return found.current(id);
        if (text) setError(NOT_A_PASS);
        timer = window.setTimeout(next, 150);
      };
      next();
    };
    start().catch((e: unknown) => {
      if (closed) return;
      setState('off');
      setError(noCamera(e));
    });
    return () => {
      closed = true;
      clearTimeout(timer);
      stream?.getTracks().forEach(x => x.stop());
    };
  }, []);

  const picture = async (file?: File) => {
    if (!file) return;
    setError('');
    try {
      const [{ default: read }, image] = await Promise.all([import('jsqr'), createImageBitmap(file)]);
      const text = look(read, document.createElement('canvas'), image, image.width, image.height, 1400);
      const id = text && readPass(text);
      if (id) onFound(id);
      else setError(text ? NOT_A_PASS : 'No code was found in that picture');
    } catch {
      setError('That picture couldn’t be read. Please choose another one.');
    }
  };

  return (
    <Dialog title="Scan a guest pass" note="Point the camera at the code on the guest’s phone" width={440} onClose={onClose}
      footer={
        <label className="btn btn-quiet cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--accent) max-sm:flex-1">
          <ImageUp size={17} aria-hidden />Choose a picture
          <input type="file" className="sr-only" accept="image/*" onChange={e => { void picture(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      }>
      {error && <Notice tone={state === 'off' ? 'amber' : 'red'}>{error}</Notice>}
      {state !== 'off' && (
        <div className="relative aspect-square overflow-hidden rounded-[18px] bg-black">
          <video ref={video} muted playsInline className="size-full object-cover" aria-label="What the camera sees" />
          <div aria-hidden className="pointer-events-none absolute inset-[14%] rounded-[24px] border-3 border-white/90" />
          {state === 'starting' && <p role="status" className="absolute inset-0 grid place-items-center text-white">Starting the camera</p>}
        </div>
      )}
    </Dialog>
  );
}

/** The button for the desk; `onFound` gets the booking. */
export function ScanButton({ onFound }: { onFound: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button edits icon={ScanLine} onClick={() => setOpen(true)}>Scan pass</Button>
    {open && <ScanDialog onClose={() => setOpen(false)} onFound={id => { setOpen(false); onFound(id); }} />}
  </>;
}

/** Checks the guest of a pass in with their family, or says where they are already. */
export function PassDialog({ id, act, onClose }: { id: string; act: (m: Move) => void; onClose: () => void }) {
  const state = useApi<Booking[]>(`/api/bookings/${id}/pass`);
  const canAct = useCan(ROUTES['POST /api/bookings/:id/check-in']);
  const coming = state.data?.filter(b => b.status === 'Reserved') ?? [];
  const next = coming.find(b => b.id === id) ?? coming.find(b => b.estCheckIn <= today()) ?? coming[0];
  if (next && canAct) return <CheckInDialog booking={next} onClose={onClose} />;
  const [first] = state.data ?? [];
  const go = (m: Move) => { onClose(); act(m); };
  return (
    <Dialog title="Guest pass" note={first && `Booking ${first.bookingId}`} width={560} onClose={onClose} footer={<Button onClick={onClose}>Go back</Button>}>
      {state.error && !state.data ? <Notice tone="amber">{state.error}</Notice> : <Loaded state={state} rows={2}>{all => <>
        <Notice tone="amber">{all.some(b => b.status === 'Checked In') ? 'Already checked in' : all.some(b => b.status === 'Checked Out') ? 'Already checked out' : 'This booking was cancelled'}</Notice>
        <ul className="-mx-5">
          {all.map(b => (b.status === 'Checked In'
            ? <GuestRow key={b.id} booking={b} act={canAct ? go : undefined} all={all} />
            : <li key={b.id} className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3 last:border-0">
              <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]" translate="no">{b.guestName}</span><span className="text-[14px] text-muted">Room {b.roomNo}</span><BookingChip status={b.status} />
            </li>))}
        </ul>
      </>}</Loaded>}
    </Dialog>
  );
}
