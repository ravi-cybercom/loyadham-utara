// Dates are plain YYYY-MM-DD strings in India time, never Date objects,
// so a stay can't move by a day because of a time zone.

export const TIME_ZONE = 'Asia/Kolkata';

export function today(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
}

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** 2026-12-23 -> 23/12/2026 */
export function showDate(date: string | null | undefined): string {
  if (!date) return '–';
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

/** 2026-12-23 -> 23 Dec */
export function showDay(date: string | null | undefined): string {
  if (!date) return '–';
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** 22 Nov 2026 to 1 Jan 2027, or 2 to 7 Feb 2027 */
export function showDays(from: string, to: string): string {
  const year = (d: string) => d.slice(0, 4);
  const end = `${showDay(to)} ${year(to)}`;
  if (from === to) return end;
  if (from.slice(0, 7) === to.slice(0, 7)) return `${showDay(from).split(' ')[0]} to ${end}`;
  return year(from) === year(to) ? `${showDay(from)} to ${end}` : `${showDay(from)} ${year(from)} to ${end}`;
}

/** The year only when it isn't this one: 24 Dec, or 1 Jan 2027 */
export const showNear = (date: string) => (date.slice(0, 4) === today().slice(0, 4) ? showDay(date) : `${showDay(date)} ${date.slice(0, 4)}`);
