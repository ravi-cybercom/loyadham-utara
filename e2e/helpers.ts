import { expect, type Locator, type Page } from '@playwright/test';

export async function signInAs(page: Page, name: string) {
  await page.goto('./');
  await page.getByRole('button', { name }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

export async function open(page: Page, path: string, heading: string | RegExp) {
  await page.goto(`./#${path}`);
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  await expect(page.getByRole('status', { name: 'Loading' })).toHaveCount(0);
}

/** Collects anything the browser complains about while a test runs. */
export function watch(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', e => problems.push(`page error: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`console: ${m.text()}`); });
  page.on('requestfailed', r => problems.push(`failed: ${r.url()}`));
  page.on('response', r => { if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`); });
  page.on('request', r => { if (!r.url().startsWith('http://localhost') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) problems.push(`outside request: ${r.url()}`); });
  return problems;
}

/** Picks from one of the site's own dropdowns. */
export async function choose(where: Page | Locator, label: string, option: string) {
  const field = where.getByRole('combobox', { name: label, exact: true });
  await field.click();
  await where.getByRole('option', { name: option, exact: true }).click();
  await expect(field).toHaveText(option);
}

/** On a phone the filters wait behind a button. */
export async function showFilters(page: Page) {
  const button = page.getByRole('button', { name: /^Filters/ });
  if (await button.isVisible() && await button.getAttribute('aria-expanded') === 'false') await button.click();
}
