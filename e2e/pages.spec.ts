import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { choose, open, signInAs, watch } from './helpers';

const PAGES: [path: string, heading: string | RegExp][] = [
  ['/', 'Today'], ['/occupancy', 'Occupancy'], ['/bookings', 'Bookings'], ['/bookings?tab=reservations', 'Bookings'],
  ['/requests', 'Requests'], ['/requests?tab=form', 'Requests'], ['/services', 'Services'], ['/services?tab=bedding', 'Services'], ['/guests', 'Guests'], ['/reports', 'Reports'], ['/room-details', 'Room details'],
  ['/rooms', 'Rooms'], ['/staff', 'Staff'], ['/users', 'Users'], ['/settings', 'Settings'], ['/events', 'Events'],
];

/** Nothing may stick out to the right. On a fault it names what does. */
async function fits(page: Page, name: string) {
  const out = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= width) return [];
    return [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > width + 1)
      .slice(0, 6).map(e => `${e.tagName} .${e.className} "${e.textContent?.slice(0, 30)}"`);
  });
  expect.soft(out, `${name} scrolls sideways`).toEqual([]);
}

async function check(page: Page, name: string, project: string) {
  await fits(page, name);
  await page.waitForTimeout(250); // let fades finish, or their colours read as low contrast
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect.soft(violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`), name).toEqual([]);
  await page.screenshot({ path: `screens/${project}/${name}.jpg`, fullPage: true, animations: 'disabled', type: 'jpeg', quality: 60, scale: 'css' });
}

for (const theme of ['light', 'dark'] as const) {
  test(`every page in ${theme}`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: theme });
    const problems = watch(page);
    await page.goto('./');
    await expect(page.getByRole('button', { name: 'Test Owner' })).toBeVisible();
    await check(page, `${theme}-sign-in`, info.project.name);
    await signInAs(page, 'Test Owner');
    for (const [path, heading] of PAGES) {
      await open(page, path, heading);
      await check(page, `${theme}-${path.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'today'}`, info.project.name);
    }
    expect(problems).toEqual([]);
  });
}

test('every page with the small side menu', async ({ page, isMobile }, info) => {
  test.skip(isMobile, 'a phone has its menu at the bottom');
  test.setTimeout(120_000);
  const problems = watch(page);
  await signInAs(page, 'Test Owner');
  const wide = new Map<string, number>();
  const width = async () => (await page.locator('main').boundingBox())!.width;
  for (const size of [{ width: 1280, height: 720 }, { width: 1920, height: 940 }]) {
    await page.setViewportSize(size);
    for (const [path, heading] of PAGES) {
      await open(page, path, heading);
      wide.set(`${size.width} ${path}`, await width());
    }
    // Every column of the guests fits beside the whole menu too
    await open(page, '/guests', 'Guests');
    expect(await page.getByRole('region', { name: 'Bookings' }).evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  }
  await page.getByRole('button', { name: 'Make the menu small' }).click();
  expect((await page.locator('aside').boundingBox())!.width).toBe(72);
  for (const size of [{ width: 1920, height: 940 }, { width: 1280, height: 720 }]) {
    await page.setViewportSize(size);
    for (const [path, heading] of PAGES) {
      await open(page, path, heading);
      expect.soft(await width(), `${path} at ${size.width}`).toBeGreaterThanOrEqual(wide.get(`${size.width} ${path}`)! + 170);
      await (size.width === 1280 ? check(page, `small-${path.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'today'}`, info.project.name) : fits(page, `${path} at 1920`));
    }
  }
  await open(page, '/guests', 'Guests');
  expect(await page.getByRole('region', { name: 'Bookings' }).evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  // The icons still take them to each page, and the choice survives a reload
  await page.locator('aside').getByRole('link', { name: 'Rooms', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Rooms' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Show the whole menu' }).click();
  await expect(page.locator('aside').getByText('Front desk')).toBeVisible();
  expect((await page.locator('aside').boundingBox())!.width).toBe(248);
  expect(problems).toEqual([]);
});

test('dialogs fit the screen and pass the same checks', async ({ page }, info) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  const shot = async (name: string) => {
    const dialog = page.getByRole('dialog').last();
    await expect(dialog).toBeVisible();
    await page.waitForTimeout(250); // it slides in
    const box = (await dialog.boundingBox())!;
    const size = page.viewportSize()!;
    expect(box.x).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width + 1);
    expect(box.y).toBeGreaterThanOrEqual(-1);
    expect(box.y + box.height).toBeLessThanOrEqual(size.height + 1);
    const { violations } = await new AxeBuilder({ page }).include('dialog[open]').analyze();
    expect.soft(violations.map(v => `${v.id}: ${v.nodes[0].target.join(' ')}`), name).toEqual([]);
    await page.screenshot({ path: `screens/${info.project.name}/dialog-${name}.jpg`, type: 'jpeg', quality: 60, scale: 'css' });
  };
  const close = async () => { await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0); };
  // What a field or the event button opens: inside the screen, and Escape closes it alone
  const panel = async (name: string, what: Locator) => {
    await expect(what).toBeVisible();
    await page.waitForTimeout(200);
    const box = (await what.boundingBox())!;
    const size = page.viewportSize()!;
    expect(Math.min(box.x, box.y)).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    expect(box.y + box.height).toBeLessThanOrEqual(size.height);
    const { violations } = await new AxeBuilder({ page }).include('.drop').analyze();
    expect.soft(violations.map(v => `${v.id}: ${v.nodes[0].target.join(' ')}`), name).toEqual([]);
    expect(await page.locator('.drop').evaluate((el, scrolls) => scrolls || el.scrollHeight <= el.clientHeight + 1, name !== 'calendar'), `${name} is cut off`).toBe(true);
    await page.screenshot({ path: `screens/${info.project.name}/panel-${name}.jpg`, type: 'jpeg', quality: 60, scale: 'css' });
    await page.keyboard.press('Escape');
    await expect(what).toHaveCount(0);
  };
  await signInAs(page, 'Test Owner');
  await open(page, '/settings', 'Settings');
  await page.getByLabel('UPI ID', { exact: true }).fill('testaccount@examplebank');
  await page.getByRole('button', { name: 'Save UPI ID' }).click();
  await expect(page.getByRole('img', { name: 'Test QR code for ₹1' })).toBeVisible();
  await check(page, 'settings-upi', info.project.name);

  // The public page with a request on it, and what the desk sees
  await open(page, '/requests?tab=form', 'Requests');
  await page.getByText('Let guests ask for a room online').click();
  const link = (await page.getByRole('link', { name: 'See the page' }).getAttribute('href'))!;
  await page.goto(link);
  await expect(page.getByLabel('Your name')).toBeVisible();
  await check(page, 'public-page', info.project.name);
  await page.getByLabel('Your name').fill('Asha Patel');
  await choose(page, 'Gender', 'Female');
  await page.getByRole('button', { name: 'Add a family member' }).click();
  await page.getByLabel('Name of guest 2').fill('Bharat Patel');
  await choose(page.getByRole('group', { name: 'Family member 2' }), 'Relation to you', 'Husband');
  await expect(page.getByRole('group', { name: 'Family member 2' }).getByRole('combobox', { name: 'Gender' })).toHaveText('Male'); // that says it already
  await page.getByLabel('Phone', { exact: true }).fill('98765 43210');
  await page.getByLabel('City', { exact: true }).fill('Surat');
  await page.getByRole('button', { name: 'Open the calendar for Arrives on' }).click();
  await page.getByRole('button', { name: 'Today' }).click();
  await page.getByRole('checkbox', { name: /^Same dates/ }).uncheck();
  await page.getByRole('checkbox', { name: /^Same phone/ }).uncheck();
  await check(page, 'public-page-filled', info.project.name);
  await page.getByLabel(/^Anything we should know/).fill('Ground floor if you can');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Your request is sent')).toBeVisible();
  await check(page, 'public-page-sent', info.project.name);
  await open(page, '/requests', 'Requests');
  await check(page, 'requests', info.project.name);
  await page.getByRole('button', { name: 'See Asha Patel’s request' }).click();
  await shot('request');
  await close();
  await page.getByRole('button', { name: /^Approve / }).click();
  await shot('approve');
  await close();
  await open(page, '/services?tab=bedding', 'Services');
  await page.getByRole('button', { name: 'Add stock' }).click();
  await shot('bedding-count');
  await close();

  await open(page, '/occupancy', 'Occupancy');
  await page.getByRole('button', { name: /^A-101/ }).click();
  await shot('room');
  await close();
  await open(page, '/bookings', 'Bookings');
  await page.getByRole('combobox', { name: 'Room', exact: true }).fill('g101');
  await page.getByRole('option', { name: /^G-101/ }).click();
  await page.getByText('Payment received').click();
  await page.getByLabel('Amount received').fill('400');
  await page.getByRole('button', { name: 'Add a family member' }).click();
  await page.getByRole('group', { name: 'Payment' }).getByRole('button', { name: 'UPI' }).click();
  await check(page, 'booking-paid', info.project.name);
  await page.getByRole('button', { name: 'Import' }).click();
  await shot('import');
  await close();
  await page.getByRole('button', { name: /^Check out / }).first().click();
  await shot('check-out');
  await close();
  await open(page, '/bookings?tab=reservations', 'Bookings');
  await page.getByRole('button', { name: /^Check in / }).nth(1).click();
  await shot('check-in');
  await close();
  await page.getByRole('button', { name: /^Take payment from / }).first().click();
  await shot('payment');
  await close();
  await open(page, '/services', 'Services');
  await page.getByRole('button', { name: 'New ticket' }).click();
  await shot('ticket');
  await page.getByRole('dialog').getByRole('combobox', { name: 'Priority' }).click();
  await panel('dropdown', page.getByRole('listbox'));
  await close();
  await open(page, '/guests', 'Guests');
  await page.getByRole('button', { name: /^Edit / }).first().click();
  await shot('edit-booking');
  await close();
  await open(page, '/rooms', 'Rooms');
  await page.getByRole('button', { name: 'Add room' }).click();
  await page.getByRole('dialog').getByText('Charge for this room').click();
  await shot('add-room');
  await close();
  await open(page, '/staff', 'Staff');
  await page.getByRole('button', { name: 'Add person' }).click();
  await shot('staff');
  await close();
  await open(page, '/users', 'Users');
  await page.getByRole('button', { name: 'Add user' }).click();
  await shot('user');
  await page.getByRole('dialog').getByRole('checkbox', { name: 'Youth shibir' }).scrollIntoViewIfNeeded();
  await shot('user-events');
  await close();
  await page.getByRole('button', { name: 'Remove Test Editor' }).click();
  await shot('remove-user');
  await close();
  await page.getByRole('button', { name: /Change event$/ }).click();
  await panel('event-menu', page.getByRole('menu'));
  await open(page, '/events', 'Events');
  await page.getByRole('button', { name: 'Add event' }).click();
  await shot('add-event');
  await page.getByRole('button', { name: 'Open the calendar for First day' }).click();
  await panel('calendar', page.getByRole('dialog', { name: 'Calendar for First day' }));
  await close();
  await page.getByRole('button', { name: 'Delete Test event' }).click();
  await shot('delete-event');
  await close();
  expect(problems).toEqual([]);
});

test('works at the narrowest and widest screens', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  for (const width of [320, 768, 1024, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    for (const [path, heading] of PAGES) {
      await open(page, path, heading);
      await fits(page, `${path} at ${width}px`);
    }
  }
});

test('prints the report and the room list without the menus', async ({ page }, info) => {
  await signInAs(page, 'Test Owner');
  for (const [path, heading] of [['/reports', 'Reports'], ['/room-details', 'Room details']] as const) {
    await open(page, path, heading);
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.print-only').getByText('Test event')).toBeVisible();
    await expect(page.locator('nav:visible, aside:visible, header:visible, button:visible')).toHaveCount(0);
    await expect(page.getByRole('table').first()).toBeVisible();
    await page.pdf({ path: `screens/${info.project.name}/print-${path.slice(1)}.pdf`, format: 'A4', printBackground: true });
    await page.emulateMedia({ media: null });
  }
  // One part prints alone
  await open(page, '/reports', 'Reports');
  await page.evaluate(() => { window.print = () => { document.documentElement.dataset.seen = [...document.querySelectorAll('[data-part].printing')].map(e => (e as HTMLElement).dataset.part).join(); window.dispatchEvent(new Event('afterprint')); }; });
  await page.getByRole('button', { name: 'Print “By city”' }).click();
  expect(await page.evaluate(() => document.documentElement.dataset.seen)).toBe('cities');
  expect(await page.locator('.printing').count()).toBe(0);
});

test('a new event with nothing in it', async ({ page }, info) => {
  test.setTimeout(120_000);
  await signInAs(page, 'Test Owner');
  await open(page, '/events', 'Events');
  await page.getByRole('button', { name: 'Add event' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Event name').fill('Shri Ghanshyam Maharaj Patotsav Mahotsav 2027');
  await dialog.getByLabel('Place').fill('Loyadham Sanskardham, Gandhinagar');
  await dialog.getByLabel('First day', { exact: true }).fill('10/02/2027');
  await dialog.getByLabel('Last day', { exact: true }).fill('14/02/2027');
  await dialog.getByRole('button', { name: 'Add event' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Rooms' })).toBeVisible();
  for (const [path, heading] of PAGES) {
    await open(page, path, heading);
    await check(page, `empty-${path.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'today'}`, info.project.name);
  }
});
