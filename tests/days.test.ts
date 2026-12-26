import { expect, it } from 'vitest';
import { stayDays } from '../shared/rules';

it('counts the days of a stay, the first and the last included', () => {
  const days = (checkIn: string, checkOut: string, status: 'Checked In' | 'Checked Out' | 'Reserved' | 'Cancelled' = checkOut ? 'Checked Out' : 'Checked In') => stayDays({ checkIn, checkOut, status }, '2027-01-02');
  expect(days('2026-12-26', '2026-12-26')).toBe(1);
  expect(days('2026-12-26', '2026-12-28')).toBe(3);
  expect(days('2026-12-31', '')).toBe(3); // still here
  expect(days('2027-01-02', '')).toBe(1);
  expect(days('', '', 'Reserved')).toBeNull();
  expect(days('2026-12-26', '', 'Cancelled')).toBeNull();
});
