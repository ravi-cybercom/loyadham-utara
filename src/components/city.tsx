import { ROUTES } from '../../shared/access';
import { likeCity, suggestCities } from '../../shared/rules';
import type { GuestChoices } from '../../shared/types';
import { useApi } from '../lib/data';
import { useCan } from '../lib/session';
import { SuggestField } from './fields';

/** Offers the cities that guests came from, so that one city doesn't end up with two spellings. */
export function CityField({ value, onChange, required }: { value: string; onChange: (city: string) => void; required?: boolean }) {
  const allowed = useCan(ROUTES['GET /api/bookings/choices']);
  const known = useApi<GuestChoices>(allowed ? '/api/bookings/choices' : null).data?.cities ?? [];
  const [like] = likeCity(value, known);
  return <SuggestField label="City" required={required} maxLength={50} value={value} suggest={typed => suggestCities(typed, known)} onChange={onChange}
    hint={like && <>Did you mean <span className="whitespace-nowrap"><button type="button" className="link min-h-6" onClick={() => onChange(like)}>{like}</button>?</span></>} />;
}
