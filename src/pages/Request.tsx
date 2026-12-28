// The public page: guests ask for a room without signing in.
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { t } from '../i18n';
import { showDays, today } from '../../shared/dates';
import { AGES } from '../../shared/rules';
import type { RequestPage } from '../../shared/types';
import { CityField } from '../components/city';
import { DateField, SelectField } from '../components/fields';
import { ALL_SAME, CHOOSE, ownPhone, People, type Member } from '../components/people';
import SignInFrame from '../components/SignInFrame';
import { Button, Loaded, Notice, PhoneField, TextArea, TextField, useAction } from '../components/ui';
import { api } from '../lib/api';
import { useApi } from '../lib/data';

export default function Request() {
  const { token = '' } = useParams();
  const state = useApi<RequestPage>(`/api/public/${encodeURIComponent(token)}`);
  useEffect(() => { document.title = t('Ask for a room · Loyadham Utara'); }, []);
  return <SignInFrame title="Ask for a room"><Loaded state={state}>{page => <Form page={page} token={token} />}</Loaded></SignInFrame>;
}

const BLANK = { guestName: '', gender: '', ageCategory: 'Adult', contact: '', city: '', arrive: '', leave: '', notes: '', website: '' };

function Form({ page, token }: { page: RequestPage; token: string }) {
  const blank = { ...BLANK, arrive: page.startDate > today() ? page.startDate : '' };
  const [form, setForm] = useState(blank);
  const [people, setPeople] = useState<Member[]>([]);
  const [same, setSame] = useState(ALL_SAME);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm(f => ({ ...f, ...patch }));
  const { busy, error, run } = useAction();

  if (sent) return (
    <div role="status">
      <CheckCircle2 size={36} className="mb-3 text-(--green)" aria-hidden />
      <h2 className="text-[21px]">Your request is sent</h2>
      <p className="mt-2">This isn’t a booking yet. The team will answer you on {form.contact}.</p>
      <Button className="mt-6" onClick={() => { setSent(false); setForm(blank); setAnswers({}); setPeople([]); setSame(ALL_SAME); }}>Send another request</Button>
    </div>
  );
  const { guestName, gender, ageCategory, ...rest } = form;
  const asks = page.form;
  return (
    <form className="grid grid-cols-2 gap-x-3 gap-y-4" onSubmit={e => {
      e.preventDefault();
      void run(async () => {
        await api('POST', `/api/public/${encodeURIComponent(token)}`, {
          ...rest, answers, people: [{ guestName, gender, ageCategory }, ...people.map(p => ({
            guestName: p.guestName, gender: p.gender, ageCategory: p.ageCategory, ...ownPhone(p, same), ...(same.dates ? {} : { arrive: p.arrive, leave: p.leave }),
          }))],
        });
        setSent(true);
        window.scrollTo(0, 0);
      });
    }}>
      <p className="col-span-full -mt-4 text-muted"><strong className="text-ink" translate="no">{page.name}</strong><br /><span translate="no">{page.place}</span>, {showDays(page.startDate, page.endDate)}</p>
      {asks.note && <p className="col-span-full rounded-[14px] bg-sunken px-4 py-3 whitespace-pre-line [overflow-wrap:anywhere]" translate="no">{asks.note}</p>}
      <TextField label="Your name" wide required maxLength={100} autoComplete="name" value={guestName} onChange={e => set({ guestName: e.target.value })} />
      <SelectField label="Gender" options={CHOOSE} value={gender} onChange={v => set({ gender: v })} />
      {asks.ages && <SelectField label="Age group" options={AGES} value={ageCategory} onChange={v => set({ ageCategory: v })} />}
      <PhoneField required autoComplete="tel" value={form.contact} onChange={contact => set({ contact })} />
      {asks.city !== 'off' && <CityField required={asks.city === 'must'} value={form.city} onChange={city => set({ city })} />}
      <DateField label="Arrives on" required min={today()} max={page.endDate} value={form.arrive} onChange={v => set({ arrive: v })} />
      {asks.leave !== 'off' && <DateField label="Leaves on" required={asks.leave === 'must'} min={form.arrive || today()} value={form.leave} onChange={v => set({ leave: v })} />}
      {asks.family && <People choose ages={asks.ages} leaves={asks.leave} people={people} days={{ arrive: form.arrive, leave: form.leave }} same={same} onChange={setPeople} onSame={setSame} max={page.endDate} />}
      {asks.questions.map(q => {
        const own = { label: q.must ? q.text : `${q.text} (optional)`, wide: true, required: q.must, value: answers[q.id] ?? '' };
        const answer = (v: string) => setAnswers(a => ({ ...a, [q.id]: v }));
        return q.choices.length
          ? <SelectField key={q.id} {...own} options={[{ value: '', label: 'Choose an answer' }, ...q.choices.map(c => ({ value: c, label: c }))]} onChange={answer} />
          : <TextField key={q.id} {...own} maxLength={150} onChange={e => answer(e.target.value)} />;
      })}
      {asks.notes !== 'off' && <TextArea label={asks.notes === 'must' ? 'What should we know?' : 'Anything we should know? (optional)'} required={asks.notes === 'must'} wide rows={2} maxLength={500} value={form.notes} onChange={e => set({ notes: e.target.value })} />}
      {/* People don't see this one; programs that fill in every form do */}
      <div className="sr-only" aria-hidden><input tabIndex={-1} autoComplete="off" name="website" value={form.website} onChange={e => set({ website: e.target.value })} /></div>
      <div className="col-span-full">
        {error && <Notice tone="red">{error}</Notice>}
        <Button look="main" type="submit" busy={busy} className="w-full">Send request</Button>
      </div>
    </form>
  );
}
