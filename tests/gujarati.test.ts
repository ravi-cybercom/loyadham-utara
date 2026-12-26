import { expect, it, vi } from 'vitest';
import { GU } from '../src/i18n/gu';

vi.stubGlobal('document', { documentElement: {} });
const { gujarati } = await import('../src/i18n');

it('puts every number and name of a text back into the Gujarati', () => {
  for (const [key, gu] of Object.entries(GU)) {
    const holes = key.match(/\{[na]\}/g)?.length ?? 0;
    const used = [...gu.matchAll(/\{(\d)\}/g)].map(m => Number(m[1])).sort();
    expect(used, key).toEqual(Array.from({ length: holes }, (_, i) => i + 1));
  }
});

it('translates sentences, dates and lists, and leaves names alone', () => {
  expect(gujarati('Asha Patel')).toBe('Asha Patel');
  expect(gujarati(' ₹1,500 not paid ')).toBe(' ₹1,500 બાકી ');
  expect(gujarati('Friday 25 December 2026')).toBe('શુક્રવાર 25 ડિસેમ્બર 2026');
  expect(gujarati('10 to 14 Feb 2027')).toBe('10 થી 14 ફેબ્રુઆરી 2027');
  expect(gujarati('Arrives today, leaves 28 Dec')).toBe('આગમન આજે, વિદાય 28 ડિસેમ્બર');
  expect(gujarati('Male,')).toBe('પુરુષ,');
  expect(gujarati('Since 25 Dec,')).toBe('25 ડિસેમ્બરથી,');
  expect(gujarati('Room G-101 is full (2 of 2 beds taken)')).toBe('રૂમ G-101 ભરેલો છે (2માંથી 2 બેડ ભરેલા)');
  expect(gujarati('Check out Asha and 2 others?')).toBe('Asha અને બીજા 2નું ચેક આઉટ કરવું છે?');
  expect(gujarati('Room M-1 is only for men, so it can’t take Asha, Nita')).toBe('રૂમ M-1 ફક્ત પુરુષો માટે છે, એટલે તેમાં Asha, Nita રહી ન શકે');
  expect(gujarati('This frees 3 beds in rooms A-101, B-102.')).toBe('રૂમ A-101, B-102માં 3 બેડ ખાલી થશે.');
  expect(gujarati('Left to give: 1 × Mattress, 41 × Pillow, 2 × Mosquito net')).toBe('આપવા માટે બાકી: 1 × ગાદલું, 41 × ઓશીકું, 2 × Mosquito net');
});
