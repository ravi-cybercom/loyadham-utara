import { expect, it } from 'vitest';
import { fitsDates, stayDays, type DatesFor } from '../shared/rules';

it('counts the days of a stay, the first and the last included', () => {
  const days = (checkIn: string, checkOut: string, status: 'Checked In' | 'Checked Out' | 'Reserved' | 'Cancelled' = checkOut ? 'Checked Out' : 'Checked In') => stayDays({ checkIn, checkOut, status }, '2027-01-02');
  expect(days('2026-12-26', '2026-12-26')).toBe(1);
  expect(days('2026-12-26', '2026-12-28')).toBe(3);
  expect(days('2026-12-31', '')).toBe(3); // still here
  expect(days('2027-01-02', '')).toBe(1);
  expect(days('', '', 'Reserved')).toBeNull();
  expect(days('2026-12-26', '', 'Cancelled')).toBeNull();
});

it('finds the people of a request by dates', () => {
  const p = { arrive: '2027-01-03', leave: '2027-01-05' };
  const open = { arrive: '2027-01-03', leave: '' };
  const fits = (by: DatesFor, from: string, to: string, who = p) => fitsDates(who, '2026-12-29', by, from, to);
  for (const by of ['arrive', 'leave', 'stay', 'asked'] as const) expect(fits(by, '', '', open)).toBe(true);
  expect([fits('arrive', '2027-01-03', '2027-01-03'), fits('arrive', '2027-01-04', ''), fits('arrive', '', '2027-01-02')]).toEqual([true, false, false]);
  // Without a leaving date too, a later From leaves them out
  expect(fits('arrive', '2027-01-04', '', open)).toBe(false);
  expect([fits('leave', '2027-01-05', ''), fits('leave', '', '2027-01-04'), fits('leave', '2027-01-01', '', open)]).toEqual([true, false, false]);
  expect([fits('stay', '2027-01-04', '2027-01-04'), fits('stay', '2027-01-06', ''), fits('stay', '', '2027-01-02'), fits('stay', '2027-02-01', '', open)]).toEqual([true, false, false, true]);
  expect([fits('asked', '2026-12-29', '2026-12-29'), fits('asked', '2026-12-30', '')]).toEqual([true, false]);
});
