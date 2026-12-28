import { useSearchParams } from 'react-router-dom';
import { ROUTES } from '../../shared/access';
import type { Requests as Asked, RoomWithCounts, Settings } from '../../shared/types';
import { FormCard, LinkCard, RequestList } from '../components/requests';
import { Loaded, PageHead, Segments } from '../components/ui';
import { useApi } from '../lib/data';
import { useCan } from '../lib/session';

type Tab = 'requests' | 'form';

/** What guests asked for on the public page, and for an Owner that page itself. */
export default function Requests() {
  const [params, setParams] = useSearchParams();
  const owner = useCan(ROUTES['PUT /api/requests/link']);
  const tab: Tab = owner && params.get('tab') === 'form' ? 'form' : 'requests';
  const state = useApi<Asked>('/api/requests');
  const rooms = useApi<RoomWithCounts[]>('/api/rooms').data ?? [];
  const settings = useApi<Settings>(tab === 'form' ? '/api/settings' : null);
  return (
    <>
      <PageHead title="Requests" note={tab === 'form' ? 'The page where guests ask for a room, and what it asks them' : 'Nobody gets a bed until you approve and choose a room'}>
        {owner && <Segments<Tab> label="Show" value={tab} onChange={t => setParams(t === 'form' ? { tab: 'form' } : {}, { replace: true })}
          options={[{ value: 'requests', label: 'Requests' }, { value: 'form', label: 'Form and link' }]} />}
      </PageHead>
      <Loaded state={state}>{data => (tab === 'form'
        ? <div className="max-w-3xl space-y-5">
          <LinkCard open={data.open} token={data.token} />
          <Loaded state={settings} rows={4}>{s => <FormCard key={JSON.stringify(s.form)} form={s.form} />}</Loaded>
        </div>
        : <RequestList data={data} rooms={rooms} />)}</Loaded>
    </>
  );
}
