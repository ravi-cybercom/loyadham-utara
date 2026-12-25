// The public page: guests ask for a room without signing in.
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { t } from '../i18n';
import { showDays, today } from '../../shared/dates';
import { AGES, GENDERS, rupees } from '../../shared/rules';
import type { RequestPage } from '../../shared/types';
import { DateField, SelectField } from '../components/fields';
import { People, type Member } from '../components/people';
import SignInFrame from '../components/SignInFrame';
import { Button, Loaded, Notice, TextArea, TextField, useAction } from '../components/ui';
import { api } from '../lib/api';
import { useApi } from '../lib/data';

export default function Request() {
  const { token = '' } = useParams();
  const state = useApi<RequestPage>(`/api/public/${encodeURIComponent(token)}`);
  useEffect(() => { document.title = t('Ask for a room · Loyadham Utara'); }, []);
  return <SignInFrame title="Ask for a room"><Loaded state={state}>{page => <Form page={page} token={token} />}</Loaded></SignInFrame>;
}

const BLANK = { guestName: '', gender: 'Male', ageCategory: 'Adult', contact: '', city: '', arrive: '', leave: '', roomType: '', notes: '', website: '' };

function Form({ page, token }: { page: RequestPage; token: string }) {
  const [form, setForm] = useState({ ...BLANK, arrive: page.startDate > today() ? page.startDate : '' });
  const [people, setPeople] = useState<Member[]>([]);
  const [sent, setSent] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm(f => ({ ...f, ...patch }));
  const { busy, error, run } = useAction();

  if (sent) return (
    <div role="status">
      <CheckCircle2 size={36} className="mb-3 text-(--green)" aria-hidden />
      <h2 className="text-[21px]">Your request is sent</h2>
      <p className="mt-2">This isn’t a booking yet. The team will answer you on {form.contact}.</p>
      <Button className="mt-6" onClick={() => { setSent(false); setForm(f => ({ ...f, guestName: '', notes: '' })); setPeople([]); }}>Send another request</Button>
    </div>
  );
  const { guestName, gender, ageCategory, ...rest } = form;
  return (
    <form className="grid grid-cols-2 gap-x-3 gap-y-4" onSubmit={e => {
      e.preventDefault();
      void run(async () => {
        await api('POST', `/api/public/${encodeURIComponent(token)}`, { ...rest, people: [{ guestName, gender, ageCategory }, ...people] });
        setSent(true);
        window.scrollTo(0, 0);
      });
    }}>
      <p className="col-span-full -mt-4 text-muted"><strong className="text-ink" translate="no">{page.name}</strong><br /><span translate="no">{page.place}</span>, {showDays(page.startDate, page.endDate)}</p>
      <TextField label="Your name" wide required maxLength={100} autoComplete="name" value={guestName} onChange={e => set({ guestName: e.target.value })} />
      <SelectField label="Gender" options={GENDERS} value={gender} onChange={v => set({ gender: v })} />
      <SelectField label="Age group" options={AGES} value={ageCategory} onChange={v => set({ ageCategory: v })} />
      <People people={people} onChange={setPeople} />
      <TextField label="Phone" type="tel" inputMode="tel" required minLength={10} maxLength={20} autoComplete="tel" value={form.contact} onChange={e => set({ contact: e.target.value })} />
      <TextField label="City" maxLength={50} autoComplete="address-level2" value={form.city} onChange={e => set({ city: e.target.value })} />
      <DateField label="Arrives on" required min={today()} max={page.endDate} value={form.arrive} onChange={v => set({ arrive: v })} />
      <DateField label="Leaves on" min={form.arrive || today()} value={form.leave} onChange={v => set({ leave: v })} />
      {page.types.length > 1 && <SelectField label="Kind of room" wide value={form.roomType} onChange={v => set({ roomType: v })}
        options={[{ value: '', label: 'Any room' }, ...page.types.map(t => ({ value: t.type, label: t.price ? `${t.type}, from ${rupees(t.price)} each` : t.type }))]} />}
      <TextArea label="Anything we should know? (optional)" wide rows={2} maxLength={500} value={form.notes} onChange={e => set({ notes: e.target.value })} />
      {/* People don't see this one; programs that fill in every form do */}
      <div className="sr-only" aria-hidden><input tabIndex={-1} autoComplete="off" name="website" value={form.website} onChange={e => set({ website: e.target.value })} /></div>
      <div className="col-span-full">
        {error && <Notice tone="red">{error}</Notice>}
        <Button look="main" type="submit" busy={busy} className="w-full">Send request</Button>
      </div>
    </form>
  );
}
