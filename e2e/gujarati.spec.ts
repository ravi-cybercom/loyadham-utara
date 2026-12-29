// Every page in Gujarati: nothing may stay in English except names and other data.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { watch } from './helpers';

const PAGES = ['/', '/occupancy', '/bookings', '/bookings?tab=reservations', '/requests', '/requests?tab=form', '/services', '/services?tab=bedding', '/guests',
  '/reports', '/room-details', '/rooms', '/staff', '/users', '/settings', '/events'];

/** Remembers every text on the screen that has a word of its own in English: names and other test data don't count. */
async function collect(page: Page) {
  await page.evaluate(() => {
    const data = new Set(Object.keys(localStorage).filter(k => k.startsWith('utara-test-data')).flatMap(k => localStorage.getItem(k)!.toLowerCase().match(/[a-z]+/g) ?? []));
    // Words that the test data holds only as field names or choices, so they must be translated
    for (const word of ['room', 'rooms', 'guest', 'booking', 'bookings', 'paid', 'status', 'notes', 'open', 'type', 'floor', 'price', 'staff', 'event', 'events', 'place', 'check', 'checked', 'in', 'out', 'reserved', 'cancelled',
      'contact', 'user', 'male', 'female', 'adult', 'child', 'gender', 'city', 'phone', 'email', 'walk', 'reservation', 'cash', 'capacity', 'today', 'reports', 'services', 'occupancy', 'history', 'details', 'mattress', 'pillow', 'blanket']) data.delete(word);
    for (const word of ['excel', 'pdf', 'whatsapp', 'upi', 'qr', 'xlsx', 'english', 'dd', 'mm', 'yyyy', 'name', 'bank', 'test', 'editor']) data.add(word);
    const seen = (globalThis as unknown as { seen: Set<string> }).seen;
    const texts: string[] = [document.title];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) texts.push(walk.currentNode.textContent ?? '');
    for (const e of document.querySelectorAll('*')) for (const a of ['aria-label', 'placeholder', 'title', 'data-label']) texts.push(e.getAttribute(a) ?? '');
    for (const t of texts.map(x => x.replace(/Test event|This site needs JavaScript to run\./g, ''))) if (!/@|https?:/.test(t) && (t.toLowerCase().match(/[a-z]{2,}/g) ?? []).some(w => !data.has(w))) seen.add(t.trim());
  });
}

test('every page in Gujarati', async ({ page }, info) => {
  test.setTimeout(150_000);
  const problems = watch(page);
  await page.addInitScript(() => { (globalThis as unknown as { seen: Set<string> }).seen = new Set(); });
  const check = async (name: string) => {
    await page.waitForTimeout(250);
    await collect(page);
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} scrolls sideways`).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect.soft(violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`), name).toEqual([]);
    await page.screenshot({ path: `screens/${info.project.name}/gu-${name}.jpg`, fullPage: true, animations: 'disabled', type: 'jpeg', quality: 60, scale: 'css' });
  };
  const shot = async (name: string) => {
    await expect(page.getByRole('dialog').last()).toBeVisible();
    await page.waitForTimeout(250);
    await collect(page);
    await page.screenshot({ path: `screens/${info.project.name}/gu-dialog-${name}.jpg`, type: 'jpeg', quality: 60, scale: 'css' });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };

  await page.goto('./');
  await page.getByRole('button', { name: 'ગુજરાતી' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'gu');
  await expect(page.getByRole('heading', { name: 'ટેસ્ટ યુઝર પસંદ કરો' })).toBeVisible();
  await check('sign-in');
  await page.getByRole('button', { name: 'Test Owner' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'આજે' })).toBeVisible();
  for (const path of PAGES) {
    await page.goto(`./#${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('.skeleton')).toHaveCount(0);
    await check(path.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'today');
  }

  // The windows behind the buttons
  const go = async (path: string) => { await page.goto(`./#${path}`); await expect(page.locator('.skeleton')).toHaveCount(0); };
  await go('/');
  await page.getByRole('button', { name: /ઇવેન્ટ બદલો$/ }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await go('/occupancy');
  await page.getByRole('button', { name: /^A-101/ }).click();
  await shot('room');
  await go('/bookings');
  await page.getByRole('combobox', { name: 'રૂમ', exact: true }).fill('m204');
  await page.getByRole('option', { name: /^M-204/ }).click();
  await page.locator('#guest-name').fill('આશા');
  await page.locator('form button[type=submit]').last().click();
  await shot('badge-question');
  await page.getByRole('combobox', { name: 'રૂમ', exact: true }).fill('g101');
  await page.getByRole('option', { name: /^G-101/ }).click();
  await page.getByText('પેમેન્ટ મળ્યું').click();
  await page.getByRole('button', { name: 'UPI' }).click();
  await page.getByLabel('મળેલી રકમ').fill('100');
  await page.getByRole('button', { name: 'છૂટ', exact: true }).click();
  await collect(page);
  await page.getByRole('button', { name: 'પછી ચૂકવશે' }).click();
  await page.getByRole('button', { name: 'પરિવારના સભ્ય ઉમેરો' }).click();
  await page.getByRole('combobox', { name: 'સ્ત્રી/પુરુષ' }).last().click();
  await page.getByRole('option', { name: 'સ્ત્રી', exact: true }).click();
  await page.getByRole('checkbox', { name: /^બધા માટે સરખી તારીખ/ }).uncheck();
  await page.getByRole('checkbox', { name: /^બધા માટે સરખો ફોન/ }).uncheck();
  await page.getByRole('checkbox', { name: /^બધા માટે એક જ બેજ/ }).uncheck();
  await check('booking-paid');
  await page.getByRole('button', { name: /નું ચેક આઉટ$/ }).first().click();
  await shot('check-out');
  await page.getByRole('button', { name: 'ઇમ્પોર્ટ' }).click();
  await shot('import');
  await go('/');
  await page.getByRole('button', { name: 'પાસ સ્કેન કરો' }).click();
  await expect(page.getByRole('dialog').getByText(/ફોટો પસંદ કરો\.$/)).toBeVisible();
  await shot('scan');
  await page.goto('./#/pass/00000000-0000-4000-8000-000000000999');
  await check('pass');
  await page.goto('./#/scan/00000000-0000-4000-8000-000000000999');
  await shot('pass');
  await go('/bookings?tab=reservations');
  await page.getByRole('button', { name: /નું ચેક ઇન$/ }).nth(1).click();
  await shot('check-in');
  await page.getByRole('button', { name: /નું રિઝર્વેશન રદ કરો$/ }).first().click();
  await shot('cancel');
  await page.getByRole('button', { name: /પાસેથી પેમેન્ટ લો$/ }).first().click();
  await shot('payment');
  await go('/services');
  await page.getByRole('button', { name: 'નવી ટિકિટ' }).click();
  await shot('ticket');
  await go('/services?tab=bedding');
  await page.getByRole('button', { name: 'સ્ટોક ઉમેરો' }).click();
  await shot('bedding');
  await page.getByRole('button', { name: 'લોટ 2 કાઢી નાખો' }).click();
  await shot('delete-lot');
  await go('/settings');
  await page.getByRole('button', { name: /^(Pillow|ઓશીકું)નું નામ બદલો$/ }).click();
  await collect(page);
  await page.keyboard.press('Escape');
  await go('/guests');
  await page.getByRole('button', { name: 'એકસાથે ફેરફાર' }).click();
  if (info.project.name !== 'phone') await page.getByRole('columnheader').getByRole('checkbox').check();
  else await page.getByText('આ પેજ પરના બધા').click();
  for (const option of ['ચેક આઉટ', 'ચેક ઇન', 'બેજ']) {
    await page.getByRole('combobox', { name: 'કામ' }).click();
    await page.getByRole('option', { name: option, exact: true }).click();
    await collect(page);
  }
  await check('mass-action');
  await page.getByRole('button', { name: 'એકસાથે ફેરફાર બંધ કરો' }).click();
  await page.getByRole('button', { name: /નું બુકિંગ સુધારો$/ }).first().click();
  await shot('edit-booking');
  await page.getByRole('button', { name: /નું બુકિંગ કાઢી નાખો$/ }).first().click();
  await shot('delete-booking');
  await go('/rooms');
  await page.getByRole('button', { name: 'રૂમ ઉમેરો' }).click();
  await shot('room-form');
  await go('/staff');
  await page.getByRole('button', { name: 'વ્યક્તિ ઉમેરો' }).click();
  await shot('staff');
  await go('/users');
  await page.getByRole('button', { name: 'યુઝર ઉમેરો' }).click();
  await shot('user');
  await page.getByRole('button', { name: 'Test Editor કાઢો' }).click();
  await shot('remove-user');
  await go('/settings');
  await page.getByRole('button', { name: /^પ્રવૃત્તિ/ }).click();
  await collect(page);
  await go('/events');
  await page.getByRole('button', { name: 'ઇવેન્ટ ઉમેરો' }).click();
  await page.getByRole('button', { name: 'પહેલો દિવસ માટે કેલેન્ડર ખોલો' }).click();
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  await shot('add-event');
  await page.getByRole('button', { name: 'Test event કાઢી નાખો' }).click();
  await shot('delete-event');

  // A booking, its receipt and the public page
  await go('/bookings');
  await page.getByRole('combobox', { name: 'રૂમ', exact: true }).fill('g101');
  await page.getByRole('option', { name: /^G-101/ }).click();
  await page.getByLabel('મહેમાનનું નામ').fill('આશા પટેલ');
  await page.getByRole('combobox', { name: 'શહેર' }).fill('Ahmdabad');
  await page.getByLabel('મહેમાનનું નામ').click();
  await collect(page);
  await page.getByRole('button', { name: 'Ahmedabad' }).click();
  await page.getByText('પેમેન્ટ મળ્યું').click();
  await page.getByLabel('મળેલી રકમ').fill('100');
  await page.getByRole('button', { name: 'ચેક ઇન', exact: true }).click();
  const receipt = await page.getByRole('link', { name: 'રસીદ મોકલો' }).getAttribute('href');
  expect(new URL(receipt!).searchParams.get('text')).toContain('મહેમાન: આશા પટેલ\nરૂમ: G-101\nચેક ઇન: ');
  // The rest is asked for at check-out, and the edit shows each payment
  await page.getByRole('button', { name: 'આશા પટેલનું ચેક આઉટ' }).click();
  await page.getByRole('dialog').getByText('પેમેન્ટ મળ્યું').click();
  await shot('check-out-part');
  await page.getByRole('button', { name: 'આશા પટેલ પાસેથી પેમેન્ટ લો' }).click();
  await page.getByLabel('મળેલી રકમ').fill('50');
  await page.getByRole('button', { name: 'અડધું પેમેન્ટ સેવ કરો' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await go('/reports');
  await check('reports-part');
  await go('/guests');
  await page.getByRole('button', { name: 'આશા પટેલ નું બુકિંગ સુધારો' }).click();
  await shot('edit-part');
  await go('/requests?tab=form');
  await page.getByText('મહેમાનો ઓનલાઇન રૂમ માગી શકે').click();
  await page.goto((await page.getByRole('link', { name: 'પેજ જુઓ' }).getAttribute('href'))!);
  await expect(page.getByLabel('તમારું નામ')).toBeVisible();
  await page.getByRole('button', { name: 'પરિવારના સભ્ય ઉમેરો' }).click();
  await check('public-page');
  await page.getByLabel('તમારું નામ').fill('આશા પટેલ');
  await page.getByLabel('મહેમાન 2નું નામ').fill('ભરત પટેલ');
  await page.getByLabel('ફોન', { exact: true }).first().fill('98765 43210');
  await page.getByRole('button', { name: 'આગમન તારીખ માટે કેલેન્ડર ખોલો' }).click();
  await page.getByRole('button', { name: 'આજે', exact: true }).click();
  await page.getByRole('button', { name: 'વિનંતી મોકલો' }).click();
  await expect(page.getByText('દરેક માટે સ્ત્રી/પુરુષ પસંદ કરો')).toBeVisible();
  for (const [i, gender] of [[0, 'સ્ત્રી'], [1, 'પુરુષ']] as const) {
    await page.getByRole('combobox', { name: 'સ્ત્રી/પુરુષ' }).nth(i).click();
    await page.getByRole('option', { name: gender, exact: true }).click();
  }
  await page.getByRole('button', { name: 'વિનંતી મોકલો' }).click();
  await expect(page.getByText('ભરત પટેલ સાથે તમારો સંબંધ પસંદ કરો')).toBeVisible();
  await page.getByRole('combobox', { name: 'તમારી સાથે સંબંધ' }).click();
  await page.getByRole('option', { name: 'પતિ', exact: true }).click();
  await page.getByRole('checkbox', { name: /^બધા માટે સરખી તારીખ/ }).uncheck();
  await page.getByRole('checkbox', { name: /^બધા માટે સરખો ફોન/ }).uncheck();
  await page.getByRole('button', { name: 'વિનંતી મોકલો' }).click();
  await expect(page.getByText('તમારી વિનંતી મોકલાઈ ગઈ')).toBeVisible();
  const back = page.url();
  await go('/requests');
  await check('requests-table');
  await page.getByRole('button', { name: 'એક્સપોર્ટ', exact: true }).click();
  const pdf = page.waitForEvent('download');
  await page.getByRole('dialog').getByRole('button', { name: 'PDF' }).click();
  await (await pdf).saveAs(`screens/${info.project.name}/requests-gu.pdfbin`);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'એક્સપોર્ટ', exact: true }).click();
  await shot('export');
  await page.getByRole('button', { name: 'આશા પટેલ ની વિનંતી જુઓ' }).click();
  await shot('request');
  await page.getByRole('button', { name: 'આશા પટેલની વિનંતી મંજૂર કરો' }).click();
  await shot('approve');
  // After its last day an event can only be looked at
  const dayFrom = (days: number) => new Date(Date.now() + 5.5 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10).split('-').reverse().join('/');
  for (const days of [-1, 8]) {
    await go('/events');
    await page.getByRole('button', { name: 'Test event સુધારો' }).click();
    await page.getByRole('dialog').getByLabel('છેલ્લો દિવસ', { exact: true }).fill(dayFrom(days));
    await page.getByRole('dialog').locator('button[type=submit]').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    if (days < 0) { await go('/bookings'); await check('over'); }
  }
  await page.goto(back);

  expect(await page.evaluate(() => [...(globalThis as unknown as { seen: Set<string> }).seen])).toEqual([]);
  // Back to English
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByLabel('Your name')).toBeVisible();
  expect(problems).toEqual([]);
});
