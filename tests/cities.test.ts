import { expect, it } from 'vitest';
import { likeCity, suggestCities } from '../shared/rules';

it('suggests a city from its first letters, and from a wrong spelling', () => {
  expect(suggestCities('sur', ['Anand', 'Surajpur'])).toEqual(expect.arrayContaining(['Surajpur', 'Surat', 'Surendranagar']));
  expect(suggestCities('sur', ['Surajpur'])[0]).toBe('Surajpur'); // the event's own first
  expect(suggestCities('surat', [])[0]).toBe('Surat');
  expect(suggestCities('Surat', [])).toEqual([]);
  for (const [typed, city] of [['Ahmdabad', 'Ahmedabad'], ['Ahemdabad', 'Ahmedabad'], ['Vadodra', 'Vadodara'], ['Rajkott', 'Rajkot'], ['Junagad', 'Junagadh']]) {
    expect(likeCity(typed, []), typed).toContain(city);
    expect(suggestCities(typed, []), typed).toContain(city);
  }
  expect(likeCity('Una', [])).toEqual([]);
  expect(likeCity('surat', [])).toEqual([]);
  expect(likeCity('Springfield', [])).toEqual([]);
});
