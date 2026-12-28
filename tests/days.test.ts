import { expect, it } from 'vitest';
import { stayDays, staysWithin } from '../shared/rules';

it('counts the days of a stay, the first and the last included', () => {
  const days = (checkIn: string, checkOut: string, status: 'Checked In' | 'Checked Out' | 'Reserved' | 'Cancelled' = checkOut ? 'Checked Out' : 'Checked In') => stayDays({ checkIn, checkOut, status }, '2027-01-02');
  expect(days('2026-12-26', '2026-12-26')).toBe(1);
  expect(days('2026-12-26', '2026-12-28')).toBe(3);
  expect(days('2026-12-31', '')).toBe(3); // still here
  expect(days('2027-01-02', '')).toBe(1);
  expect(days('', '', 'Reserved')).toBeNull();
  expect(days('2026-12-26', '', 'Cancelled')).toBeNull();
});

it('finds who stays between two dates', () => {
  const p = { arrive: '2027-01-03', leave: '2027-01-05' };
  const within = (from: string, to: string, who = p) => staysWithin(who, from, to);
  expect(within('', '')).toBe(true);
  expect(within('2027-01-01', '2027-01-02')).toBe(false); // not arrived yet
  expect(within('2027-01-01', '2027-01-03')).toBe(true);
  expect(within('2027-01-05', '2027-01-09')).toBe(true); // the day they leave
  expect(within('2027-01-06', '')).toBe(false); // left already
  expect(within('', '2027-01-02')).toBe(false);
  expect(within('2027-01-04', '2027-01-04')).toBe(true);
  expect(within('2027-02-01', '', { ...p, leave: '' })).toBe(true); // no leaving date
});
