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
import { Mark, Toran } from '../components/art';
import LangSwitch from '../components/LangSwitch';
import { Button, Loaded, Notice, PhoneField, TextArea, TextField, useAction } from '../components/ui';
import { api } from '../lib/api';
import { useApi } from '../lib/data';

export default function Request() {
  const { token = '' } = useParams();
  const state = useApi<RequestPage>(`/api/public/${encodeURIComponent(token)}`);
  useEffect(() => { document.title = t('Ask for a room · Loyadham Utara'); }, []);
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-card">
        <Toran className="block" />
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-5 pt-1 pb-3 lg:px-10">
          <span className="flex min-w-0 items-center gap-3"><Mark size={40} /><span lang="gu" translate="no" className="text-[19px] leading-tight font-semibold">લોયાધામ મહોત્સવ</span></span>
          <LangSwitch />
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-5 py-7 lg:px-10 lg:py-10">
        <h1 className="mb-1 text-[28px] lg:text-[34px]">Ask for a room</h1>
        <Loaded state={state}>{page => <Form page={page} token={token} />}</Loaded>
      </main>
    </div>
  );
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
    <div role="status" className="card mt-5 p-6 lg:p-10">
      <CheckCircle2 size={36} className="mb-3 text-(--green)" aria-hidden />
      <h2 className="text-[21px]">Your request is sent</h2>
      <p className="mt-2">This isn’t a booking yet. The team will answer you on {form.contact}.</p>
      <Button className="mt-6" onClick={() => { setSent(false); setForm(blank); setAnswers({}); setPeople([]); setSame(ALL_SAME); }}>Send another request</Button>
    </div>
  );
  const { guestName, gender, ageCategory, ...rest } = form;
  const asks = page.form;
  return <>
    <p className="mb-5 text-muted"><strong className="text-ink" translate="no">{page.name}</strong>, <span translate="no">{page.place}</span>, {showDays(page.startDate, page.endDate)}</p>
    {asks.note && <p className="mb-5 rounded-[14px] bg-sunken px-5 py-4 whitespace-pre-line [overflow-wrap:anywhere]" translate="no">{asks.note}</p>}
    <form className="card grid grid-cols-2 gap-x-3 gap-y-4 p-5 lg:grid-cols-4 lg:gap-x-5 lg:gap-y-5 lg:p-8" onSubmit={e => {
      e.preventDefault();
      void run(async () => {
        await api('POST', `/api/public/${encodeURIComponent(token)}`, {
          ...rest, answers, people: [{ guestName, gender, ageCategory }, ...people.map(p => ({
            guestName: p.guestName, gender: p.gender, ageCategory: p.ageCategory, relation: p.relation, ...ownPhone(p, same), ...(same.dates ? {} : { arrive: p.arrive, leave: p.leave }),
          }))],
        });
        setSent(true);
        window.scrollTo(0, 0);
      });
    }}>
      <div className="col-span-2"><TextField label="Your name" required maxLength={100} autoComplete="name" value={guestName} onChange={e => set({ guestName: e.target.value })} /></div>
      <SelectField label="Gender" options={CHOOSE} value={gender} onChange={v => set({ gender: v })} />
      {asks.ages && <SelectField label="Age group" options={AGES} value={ageCategory} onChange={v => set({ ageCategory: v })} />}
      <PhoneField required autoComplete="tel" value={form.contact} onChange={contact => set({ contact })} />
      {asks.city !== 'off' && <CityField required={asks.city === 'must'} value={form.city} onChange={city => set({ city })} />}
      <DateField label="Arrives on" required min={today()} max={page.endDate} value={form.arrive} onChange={v => set({ arrive: v })} />
      {asks.leave !== 'off' && <DateField label="Leaves on" required={asks.leave === 'must'} min={form.arrive || today()} value={form.leave} onChange={v => set({ leave: v })} />}
      {asks.family && <People choose open ages={asks.ages} leaves={asks.leave} people={people} days={{ arrive: form.arrive, leave: form.leave }} same={same} onChange={setPeople} onSame={setSame} max={page.endDate} />}
      {asks.questions.map(q => {
        const own = { label: q.must ? q.text : `${q.text} (optional)`, required: q.must, value: answers[q.id] ?? '' };
        const answer = (v: string) => setAnswers(a => ({ ...a, [q.id]: v }));
        return <div key={q.id} className="col-span-2">{q.choices.length
          ? <SelectField {...own} options={[{ value: '', label: 'Choose an answer' }, ...q.choices.map(c => ({ value: c, label: c }))]} onChange={answer} />
          : <TextField {...own} maxLength={150} onChange={e => answer(e.target.value)} />}</div>;
      })}
      {asks.notes !== 'off' && <TextArea label={asks.notes === 'must' ? 'What should we know?' : 'Anything we should know? (optional)'} required={asks.notes === 'must'} wide rows={2} maxLength={500} value={form.notes} onChange={e => set({ notes: e.target.value })} />}
      {/* People don't see this one; programs that fill in every form do */}
      <div className="sr-only" aria-hidden><input tabIndex={-1} autoComplete="off" name="website" value={form.website} onChange={e => set({ website: e.target.value })} /></div>
      <div className="col-span-full">
        {error && <Notice tone="red">{error}</Notice>}
        <Button look="main" type="submit" busy={busy} className="w-full sm:w-auto sm:min-w-56">Send request</Button>
      </div>
    </form>
  </>;
}
