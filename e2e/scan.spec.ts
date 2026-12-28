// A guest's pass, from the message to the desk's camera. The browser's camera plays a file here:
// a picture of the pass as the guest's phone shows it.
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { open, signInAs, watch } from './helpers';

const SEEN = join(tmpdir(), `utara-pass-${process.pid}.mjpeg`);
test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${SEEN}`] } });

let problems: string[];
test.beforeEach(async ({ page }) => { problems = watch(page); });
test.afterEach(() => { expect(problems).toEqual([]); });
const dialog = (page: Page) => page.getByRole('dialog').last();

/** A guest who is still to come, and the pass link in the message to them */
async function somePass(page: Page) {
  await open(page, '/bookings?tab=reservations', 'Bookings');
  const row = page.locator('li').filter({ has: page.locator('button[aria-label^="Check in "]') }).first();
  const name = (await row.locator('button[aria-label^="Check in "]').getAttribute('aria-label'))!.replace('Check in ', '');
  const href = await row.getByRole('link', { name: /on WhatsApp$/ }).getAttribute('href');
  return { name, link: /http\S+#\/pass\/\S+/.exec(new URL(href!).searchParams.get('text')!)![0] };
}

/** Opens the pass as a guest would, signed out, and points the camera at it. */
async function show(page: Page, link: string, picture?: string) {
  const guest = await page.context().browser()!.newContext({ viewport: { width: 412, height: 900 } });
  const phone = await guest.newPage();
  const asked: string[] = [];
  phone.on('request', r => { if (r.url().includes('/api/')) asked.push(r.url()); });
  await phone.goto(link);
  await expect(phone.getByRole('heading', { name: 'Your guest pass' })).toBeVisible();
  await expect(phone.getByRole('img', { name: 'Your pass code' })).toBeVisible();
  await expect(phone.getByRole('img', { name: 'Your pass code' })).toBeInViewport({ ratio: 1 });
  expect((await new AxeBuilder({ page: phone }).analyze()).violations.map(v => v.id)).toEqual([]);
  if (picture) await phone.screenshot({ path: picture, type: 'jpeg', quality: 70, scale: 'css' });
  const code = (await phone.getByRole('img', { name: 'Your pass code' }).boundingBox())!;
  writeFileSync(SEEN, await phone.screenshot({ type: 'jpeg', quality: 90, scale: 'css', clip: { x: Math.round(code.x) - 28, y: Math.round(code.y) - 28, width: 320, height: 320 } }));
  const whole = await phone.screenshot();
  expect(asked).toEqual([]);
  await guest.close();
  return whole;
}

test('checks a guest in from the pass on their phone', async ({ page }, info) => {
  await signInAs(page, 'Test Front Desk');
  const { name, link } = await somePass(page);
  await show(page, link, `screens/${info.project.name}/guest-pass.jpg`);

  await open(page, '/', 'Today');
  await page.getByRole('button', { name: 'Scan pass' }).click();
  await expect(dialog(page).getByRole('heading', { name: new RegExp(`^Check in ${name}`) })).toBeVisible({ timeout: 20_000 });
  await dialog(page).getByRole('button', { name: 'Check in', exact: true }).click();
  await expect(page.getByText(new RegExp(`^${name}.* checked in$`))).toBeVisible();

  // The same pass again, this time with the phone's own camera
  await page.goto(link.replace('/pass/', '/scan/'));
  await expect(dialog(page)).toContainText('Already checked in');
  await expect(dialog(page).getByRole('button', { name: `Check out ${name}` })).toBeVisible();
  await page.screenshot({ path: `screens/${info.project.name}/pass-again.jpg`, type: 'jpeg', quality: 60, scale: 'css' });
  await dialog(page).getByRole('button', { name: `Check out ${name}` }).click();
  await expect(dialog(page).getByRole('heading', { name: /^Check out/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).not.toHaveURL(/pass=/);
});

test('says when a code or a picture isn’t a pass', async ({ page }, info) => {
  await signInAs(page, 'Test Owner');
  // An empty wall in front of the camera
  const wall = await page.screenshot({ type: 'jpeg', clip: { x: 0, y: 0, width: 320, height: 320 } });
  writeFileSync(SEEN, wall);
  const { name, link } = await somePass(page);
  await page.getByRole('button', { name: 'Scan pass' }).click();
  await expect(dialog(page).getByLabel('What the camera sees')).toBeVisible();
  await expect(dialog(page).getByText('Starting the camera')).toHaveCount(0);
  await page.screenshot({ path: `screens/${info.project.name}/scan.jpg`, type: 'jpeg', quality: 60, scale: 'css' });
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
  const file = dialog(page).locator('input[type=file]');
  await file.setInputFiles({ name: 'wall.jpg', mimeType: 'image/jpeg', buffer: wall });
  await expect(dialog(page)).toContainText('No code was found in that picture');
  await file.setInputFiles({ name: 'notes.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('no picture') });
  await expect(dialog(page)).toContainText('That picture couldn’t be read');
  await file.setInputFiles({ name: 'pass.png', mimeType: 'image/png', buffer: await show(page, link) });
  await expect(dialog(page).getByRole('heading', { name: new RegExp(`^Check in ${name}`) })).toBeVisible();
  // A pass from somewhere else
  await page.goto('./#/scan/00000000-0000-4000-8000-000000000999');
  await expect(dialog(page)).toContainText('This pass isn’t from this event, or its booking was deleted');
  await page.goto('./#/pass/half-a-link');
  await expect(page.getByText('This link isn’t complete')).toBeVisible();
});
