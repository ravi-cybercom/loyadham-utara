// The whole site against the real server and a real database.
import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { open } from './helpers';

test('first Owner signs in, changes the password, sets up a room and checks a guest in', async ({ page, browser }) => {
  const out = execFileSync('npm', ['run', '-s', 'create-owner', '--', 'first@example.org', 'First Owner'], { encoding: 'utf8' });
  const first = /password: (\S+)/.exec(out)![1];

  await page.goto('./');
  await page.getByLabel('Email').fill('first@example.org');
  await page.getByRole('textbox', { name: 'Password' }).fill('wrong password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText('That email or password is not right');
  await page.getByRole('textbox', { name: 'Password' }).fill(first);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('heading', { name: 'Choose your own password' })).toBeVisible();
  await page.getByLabel('Present password').fill(first);
  await page.getByLabel('New password', { exact: true }).fill('my own long password');
  await page.getByLabel('New password again').fill('my own long password');
  await page.getByRole('button', { name: 'Save password' }).click();
  // A new site has no event yet
  await expect(page.getByText('Add your first event')).toBeVisible();
  await expect(page.getByText('Test data')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add event' }).click();
  await page.getByLabel('Event name').fill('Real Mahotsav');
  await page.getByLabel('Place').fill('Loyadham');
  await page.getByLabel('First day', { exact: true }).fill('01/01/2026');
  await page.getByLabel('Last day', { exact: true }).fill('31/12/2027');
  await page.getByRole('dialog').getByRole('button', { name: 'Add event' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Rooms' })).toBeVisible();
  await page.getByRole('button', { name: 'Add room' }).click();
  await page.getByLabel('Room number').last().fill('R-7');
  await page.getByLabel('Building', { exact: true }).fill('Real Bhavan');
  await page.getByRole('button', { name: 'Save room' }).click();
  await open(page, '/bookings', 'Bookings');
  await page.getByRole('combobox', { name: 'Room', exact: true }).fill('R-7');
  await page.getByRole('option', { name: /^R-7/ }).click();
  await page.getByLabel('Guest’s name').fill('ગીતાબેન પટેલ');
  await page.getByRole('button', { name: 'Check in', exact: true }).last().click();
  await expect(page.getByText(/ગીતાબેન પટેલ is checked in to R-7/)).toBeVisible();

  // The account menu: change the password, or sign out
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitem', { name: 'Change password' }).click();
  await expect(page.getByRole('heading', { name: 'Change password' })).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Bookings' })).toBeVisible();

  // A second device sees it, also what changes later, and is signed out when its token stops working
  const other = await (await browser.newContext()).newPage();
  await other.clock.install();
  const answers: string[] = [];
  other.on('response', r => { if (r.url().includes('/api/') && r.request().method() === 'GET') answers.push(`${r.status()} ${new URL(r.url()).pathname}`); });
  await other.goto(page.url().split('#')[0]);
  await other.getByLabel('Email').fill('first@example.org');
  await other.getByRole('textbox', { name: 'Password' }).fill('my own long password');
  await other.getByRole('button', { name: 'Sign in' }).click();
  await other.getByRole('link', { name: 'Occupancy' }).first().click();
  await expect(other.getByRole('button', { name: /^R-7/ })).toBeVisible();
  await open(page, '/bookings', 'Bookings');
  await page.getByRole('combobox', { name: 'Room', exact: true }).fill('R-7');
  await page.getByRole('option', { name: /^R-7/ }).click();
  await page.getByLabel('Guest’s name').fill('Second Guest');
  await page.getByRole('button', { name: 'Check in', exact: true }).last().click();
  await expect(page.getByText(/^Second Guest is checked in/)).toBeVisible();
  await expect.poll(() => answers.filter(a => a === '200 /api/changes').length).toBe(1);
  await other.clock.runFor(66_000);
  await expect(other.getByRole('button', { name: /^R-7/ })).toContainText('2 of');
  // Nothing changed since: one small question, and no list. After a while with nobody there, not even that.
  await other.clock.runFor(5000);
  answers.length = 0;
  await other.clock.runFor(61_000);
  await expect.poll(() => answers).toHaveLength(1);
  expect(answers[0]).toMatch(/\/api\/changes$/);
  await other.clock.runFor(10 * 60_000);
  await other.waitForTimeout(500);
  answers.length = 0;
  await other.clock.runFor(5 * 60_000);
  await other.waitForTimeout(500);
  expect(answers).toEqual([]);
  await other.mouse.move(200, 200);
  await expect.poll(() => answers.length).toBe(1);
  // Loading again without a change brings no list either
  answers.length = 0;
  await other.getByRole('button', { name: 'Load again' }).click();
  await expect.poll(() => answers).toContain('304 /api/dashboard');
  execFileSync('npm', ['run', '-s', 'create-owner', '--', 'first@example.org', 'First Owner']);
  await other.getByRole('button', { name: 'Load again' }).click();
  await expect(other.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});

test('says so when the server can’t be reached', async ({ page }) => {
  await page.route('**/api/**', r => r.abort());
  await page.goto('./');
  await page.getByLabel('Email').fill('a@example.org');
  await page.getByRole('textbox', { name: 'Password' }).fill('x');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText('Can’t reach the server');
});
