import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import readExcel, { readSheet } from 'read-excel-file/node';
import writeExcel from 'write-excel-file/node';
import { choose, open, showFilters, signInAs, watch } from './helpers';
import { addDays, showDate, today } from '../shared/dates';

let problems: string[];
test.beforeEach(async ({ page }) => { problems = watch(page); });
test.afterEach(() => { expect(problems).toEqual([]); });

const dialog = (page: Page) => page.getByRole('dialog').last();

async function pickRoom(page: Page, text: string, room: string) {
  await page.getByRole('combobox', { name: 'Room', exact: true }).fill(text);
  await page.getByRole('option', { name: new RegExp(`^${room}`) }).click();
}

test('checks a guest in, warns when the room is full, and checks them out', async ({ page }) => {
  await signInAs(page, 'Test Front Desk');
  await open(page, '/bookings', 'Bookings');
  await pickRoom(page, 'g102', 'G-102');
  await page.getByLabel('Guest’s name').fill('રમેશભાઈ ટેસ્ટ 99');
  await page.getByLabel('City', { exact: true }).fill('Surat');
  await page.getByRole('button', { name: 'One pillow more' }).click();
  await page.getByRole('button', { name: 'Check in', exact: true }).last().click();
  await expect(dialog(page)).toContainText('is full');
  await dialog(page).getByRole('button', { name: 'Add anyway' }).click();
  await expect(page.getByText(/is checked in to G-102/)).toBeVisible();
  await expect(page.getByText(/^Booking \d{5}, room G-102/)).toBeVisible();
  // Everything is empty again for the next guest
  await expect(page.getByLabel('Guest’s name')).toBeFocused();
  for (const field of [page.getByLabel('Guest’s name'), page.getByLabel('City', { exact: true }), page.getByLabel('Phone', { exact: true }), page.getByLabel('Leaves on', { exact: true }), page.getByRole('combobox', { name: 'Room', exact: true })]) await expect(field).toHaveValue('');
  await expect(page.getByRole('group', { name: 'Pillow' }).getByRole('status')).toHaveText('0');

  await open(page, '/occupancy', 'Occupancy');
  await expect(page.getByRole('button', { name: /^G-102 Overbooked/ })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Find a room or guest' }).fill('ટેસ્ટ');
  await page.getByRole('button', { name: /^G-102/ }).click();
  await dialog(page).getByRole('button', { name: 'Check out રમેશભાઈ ટેસ્ટ' }).click();
  await expect(dialog(page)).toContainText('They were given 1 × Pillow');
  await dialog(page).getByRole('button', { name: 'Check out', exact: true }).click();
  await expect(page.getByText('રમેશભાઈ ટેસ્ટ is checked out')).toBeVisible();
});

test('takes a reservation, confirms one arrival and cancels another', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/bookings?tab=reservations', 'Bookings');
  for (const name of ['Arriving Guest', 'Cancelling Guest']) {
    await pickRoom(page, 'S-201', 'S-201');
    await page.getByLabel('Guest’s name').fill(name);
    await page.getByRole('button', { name: 'Save reservation' }).click();
    await expect(page.getByText(new RegExp(`${name} is booked into S-201`))).toBeVisible();
  }
  await page.getByRole('button', { name: 'Check in Arriving Guest' }).click();
  await dialog(page).getByRole('button', { name: 'One mattress more' }).click();
  await dialog(page).getByRole('button', { name: 'Check in', exact: true }).click();
  await expect(page.getByText('Arriving Guest is checked in')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel Cancelling Guest’s reservation' }).click();
  await dialog(page).getByRole('button', { name: 'Cancel reservation' }).click();
  await expect(page.getByRole('button', { name: 'Check in Cancelling Guest' })).toHaveCount(0);

  await open(page, '/guests', 'Guests');
  await page.getByRole('searchbox', { name: 'Name, phone or city' }).fill('Cancelling');
  await expect(page.getByText('1 booking found')).toBeVisible();
  await expect(page.locator('tbody')).toContainText('Cancelled');
});

test('edits and deletes a past booking', async ({ page }) => {
  await signInAs(page, 'Test Editor');
  await open(page, '/guests', 'Guests');
  await showFilters(page);
  await choose(page, 'Status', 'Checked Out');
  await expect(page.getByText(/bookings found/)).toBeVisible();
  await expect(page.locator('tbody')).not.toContainText('Checked In');
  await page.getByRole('button', { name: /^Edit / }).first().click();
  await dialog(page).getByLabel('Guest’s name').fill('Renamed Guest');
  await dialog(page).getByLabel('City').fill('');
  await dialog(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('The booking is updated')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Name, phone or city' }).fill('Renamed');
  await expect(page.getByText('1 booking found')).toBeVisible();
  await page.getByRole('button', { name: 'Delete Renamed Guest’s booking' }).click();
  await dialog(page).getByRole('button', { name: 'Delete booking' }).click();
  await expect(page.getByText('No booking matches')).toBeVisible();
});

test('adds, closes and deletes a room', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/rooms', 'Rooms');
  await page.getByRole('button', { name: 'Add room' }).click();
  await dialog(page).getByLabel('Room number').fill('Z-1');
  await dialog(page).getByLabel('Building').fill('New Bhavan');
  await dialog(page).getByRole('button', { name: 'Save room' }).click();
  await expect(page.getByText('Room Z-1 is added')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Room number' }).fill('Z-1');
  await page.getByRole('button', { name: 'Edit room Z-1' }).click();
  await dialog(page).getByText('Open for guests').click();
  await dialog(page).getByRole('button', { name: 'Save room' }).click();
  await expect(page.locator('tbody')).toContainText('Closed');
  await page.getByRole('button', { name: 'Delete room Z-1' }).click();
  await dialog(page).getByRole('button', { name: 'Delete room' }).click();
  await expect(page.getByText('No room matches')).toBeVisible();
  // A room with guests can't go
  await page.getByRole('searchbox', { name: 'Room number' }).fill('A-101');
  await page.getByRole('button', { name: 'Delete room A-101' }).click();
  await dialog(page).getByRole('button', { name: 'Delete room' }).click();
  await expect(dialog(page).getByRole('alert')).toContainText('still has guests');
});

test('handles tickets, staff and lists', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/services', 'Services');
  await page.getByRole('button', { name: 'New ticket' }).click();
  await dialog(page).getByRole('combobox', { name: 'Room', exact: true }).fill('m204');
  await dialog(page).getByRole('option', { name: /^M-204/ }).click();
  await dialog(page).getByLabel('What’s wrong?').fill('Door lock is stuck');
  await choose(dialog(page), 'Priority', 'High');
  await dialog(page).getByRole('button', { name: 'Save ticket' }).click();
  await expect(page.getByText('Door lock is stuck')).toBeVisible();
  await page.getByRole('button', { name: 'Edit the ticket for M-204' }).click();
  await choose(dialog(page), 'Status', 'Completed');
  await dialog(page).getByRole('button', { name: 'Save ticket' }).click();
  await expect(page.getByText('Door lock is stuck')).toHaveCount(0);

  await open(page, '/staff', 'Staff');
  await page.getByRole('button', { name: 'Add person' }).click();
  await dialog(page).getByLabel('Name').fill('New Helper');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('New Helper', { exact: true })).toBeVisible();

  await open(page, '/settings', 'Settings');
  await page.getByRole('textbox', { name: 'New room type' }).fill('Family');
  await page.getByRole('textbox', { name: 'New room type' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Remove Family' })).toBeVisible();
  await page.getByRole('button', { name: 'Rename General' }).click();
  await page.getByRole('textbox', { name: 'New name for General' }).fill('family');
  await page.getByRole('textbox', { name: 'New name for General' }).press('Enter');
  await expect(page.getByText('family is already in the list')).toBeVisible();
  await page.getByRole('textbox', { name: 'New name for General' }).fill('Standard');
  await page.getByRole('textbox', { name: 'New name for General' }).press('Enter');
  await expect(page.getByText('General is now called Standard')).toBeVisible();
  await page.getByRole('button', { name: /^Activity/ }).click();
  await expect(page.getByText(/added staff: New Helper/)).toBeVisible();
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('shows each user only their own pages', async ({ page }) => {
  await signInAs(page, 'Test Viewer');
  await expect(page.getByRole('button', { name: /^Check (in|out)/ })).toHaveCount(0);
  await page.goto('./#/users');
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  const phone = await page.getByRole('button', { name: 'More' }).isVisible();
  if (phone) await page.getByRole('button', { name: 'More' }).click();
  const nav = phone ? dialog(page) : page.getByRole('complementary');
  await expect(nav.getByRole('link')).toHaveText(['Today', 'Occupancy', 'Reports', 'Settings']);
  if (phone) await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitem', { name: 'Switch test user' }).click();
  await expect(page.getByRole('heading', { name: 'Choose a test user' })).toBeVisible();
});

test('keeps data after a reload, and starts fresh when asked', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/staff', 'Staff');
  await page.getByRole('button', { name: 'Remove Yash Gohil' }).click();
  await dialog(page).getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('Yash Gohil', { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Ketan Bhatt')).toBeVisible();
  await expect(page.getByText('Yash Gohil', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Fresh data' }).click();
  await dialog(page).getByRole('button', { name: 'Fresh data' }).click();
  await expect(page.getByText('Yash Gohil', { exact: true })).toBeVisible();
});

test('charges for a room, with a discount, from check-in to the report', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/rooms', 'Rooms');
  await page.getByRole('button', { name: 'Add room' }).click();
  await dialog(page).getByLabel('Room number').fill('Q-1');
  await dialog(page).getByText('Charge for this room').click();
  await dialog(page).getByLabel('Price per guest').fill('1500');
  await dialog(page).getByRole('button', { name: 'Save room' }).click();
  await expect(page.getByRole('row', { name: /Q-1/ })).toContainText('₹1,500');

  await open(page, '/bookings', 'Bookings');
  await pickRoom(page, 'q1', 'Q-1');
  await expect(page.getByText('₹1,500 for each guest')).toBeVisible();
  const payment = page.getByRole('group', { name: 'Payment' });
  await payment.getByText('Payment received').click();
  await expect(payment.getByLabel('Amount received')).toHaveValue('1500');
  await payment.getByLabel('Amount received').fill('1200');
  await expect(payment.getByText('₹300 less than ₹1,500')).toBeVisible();
  await payment.getByRole('group', { name: 'The other ₹300' }).getByRole('button', { name: 'Discount' }).click();
  await page.getByLabel('Guest’s name').fill('Discount Guest');
  await page.getByRole('button', { name: 'Check in', exact: true }).last().click();
  await expect(page.getByText(/^Booking \d+, room Q-1, ₹1,200 paid/)).toBeVisible();
  // The next guest hasn't paid until someone says so
  await expect(payment).toHaveCount(0);
  await pickRoom(page, 'q1', 'Q-1');
  await expect(payment.getByRole('switch')).not.toBeChecked();
  await page.getByLabel('Guest’s name').fill('Owing Guest');
  await page.getByRole('button', { name: 'Check in', exact: true }).last().click();
  await expect(page.getByText(/Owing Guest is checked in/)).toBeVisible();

  await open(page, '/occupancy', 'Occupancy');
  await page.getByRole('button', { name: /^Q-1/ }).click();
  await dialog(page).getByRole('button', { name: '₹1,500 not paid' }).click();
  await expect(dialog(page).getByRole('button', { name: 'Mark as paid' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toContainText('Room Q-1');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^Q-1/ })).toContainText('₹1,500 not paid');
  await open(page, '/', 'Today');
  await page.getByRole('button', { name: 'Take payment from Owing Guest' }).click();
  await dialog(page).getByRole('button', { name: 'Mark as paid' }).click();
  await expect(page.getByText('Owing Guest paid ₹1,500')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Take payment from Owing Guest' })).toHaveCount(0);

  await open(page, '/guests', 'Guests');
  await page.getByRole('searchbox', { name: 'Name, phone or city' }).fill('Discount Guest');
  await expect(page.getByText('1 booking found')).toBeVisible();
  await expect(page.locator('tbody')).toContainText('Paid ₹1,200');
  await open(page, '/reports', 'Reports');
  const row = page.getByRole('region', { name: 'Payments by building' }).getByRole('row', { name: /^Other rooms/ });
  await expect(row).toContainText('₹2,700');
  await expect(row).toContainText('₹300');
});

test('opens a guest from Occupancy, Today and Bookings to change their details', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/occupancy', 'Occupancy');
  await page.getByRole('button', { name: /^A-101/ }).click();
  await dialog(page).getByRole('button', { name: 'Edit Asha Solanki’s booking' }).click();
  await expect(dialog(page).getByLabel('Guest’s name')).toHaveValue('Asha Solanki');
  await dialog(page).getByLabel('Phone').fill('9876501234');
  // The first letters are enough
  await dialog(page).getByRole('combobox', { name: 'City' }).fill('nav');
  await expect(page.getByRole('option').first()).toHaveText('Navsari');
  await dialog(page).getByRole('combobox', { name: 'City' }).press('Enter');
  await expect(dialog(page).getByRole('combobox', { name: 'City' })).toHaveValue('Navsari');
  await dialog(page).getByRole('button', { name: 'Save changes' }).click();
  // Back in the room, with the new details
  await expect(dialog(page)).toContainText('Room A-101');
  const row = dialog(page).getByRole('row').filter({ hasText: 'Asha Solanki' });
  await expect(row).toContainText('9876501234, Female');
  await expect(row).toContainText('Navsari');
  await expect(row.getByRole('link', { name: 'Send Asha Solanki’s receipt on WhatsApp' })).toHaveAttribute('href', /wa\.me/);
  await page.keyboard.press('Escape');
  for (const [path, heading] of [['/', 'Today'], ['/bookings', 'Bookings']] as const) {
    await open(page, path, heading);
    await page.getByRole('button', { name: /^Edit .*’s booking$/ }).first().click();
    await expect(dialog(page).getByRole('button', { name: 'Save changes' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});

test('each event has its own bedding, or none', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  // A new kind: it can be given, stocked and exported at once
  await open(page, '/settings', 'Settings');
  const box = page.getByRole('textbox', { name: 'New kind of bedding' });
  await box.fill('Mosquito net');
  await box.press('Enter');
  await expect(page.getByText('Mosquito net is added')).toBeVisible();
  await open(page, '/bookings', 'Bookings');
  await expect(page.getByRole('group', { name: 'Bedding given' }).getByRole('group')).toHaveCount(4);
  await pickRoom(page, 'a203', 'A-203');
  await page.getByLabel('Guest’s name').fill('Net Guest');
  await page.getByRole('button', { name: 'One mosquito net more' }).click();
  await page.getByRole('button', { name: 'Check in', exact: true }).last().click();
  await expect(page.getByText(/Net Guest is checked in/)).toBeVisible();
  await open(page, '/occupancy', 'Occupancy');
  await expect(page.getByRole('button', { name: /^A-203/ })).toContainText(test.info().project.name === 'phone' ? 'A-203' : '1 × Mosquito net');
  await open(page, '/services?tab=bedding', 'Services');
  await expect(page.getByRole('region', { name: 'Mosquito net' })).toContainText('with guests');
  await page.getByRole('button', { name: 'Add stock' }).click();
  await dialog(page).getByLabel('Mosquito net').fill('20');
  await dialog(page).getByRole('button', { name: 'Add stock' }).click();
  await expect(page.getByRole('region', { name: 'Mosquito net' })).toContainText('left of 20');

  // What is in use can get another name
  await open(page, '/settings', 'Settings');
  await expect(page.getByRole('button', { name: 'Rename Pillow' })).toBeVisible();
  await expect(page.getByText(/^Used by \d+ bookings and 3 lots of stock$/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Rename Mosquito net' }).click();
  await page.getByRole('textbox', { name: 'New name for Mosquito net' }).fill('Net');
  await page.getByRole('textbox', { name: 'New name for Mosquito net' }).press('Enter');
  await expect(page.getByText('Mosquito net is now called Net')).toBeVisible();
  await page.getByRole('textbox', { name: 'New kind of bedding' }).fill('Towel');
  await page.getByRole('textbox', { name: 'New kind of bedding' }).press('Enter');
  await page.getByRole('button', { name: 'Remove Towel' }).click();
  await expect(page.getByText('Towel is removed')).toBeVisible();
  await page.screenshot({ path: `screens/${test.info().project.name}/lists.jpg`, type: 'jpeg', scale: 'css', fullPage: true });
  await open(page, '/bookings', 'Bookings');
  await page.getByRole('searchbox', { name: 'Name, room, city or phone' }).fill('Net Guest');
  await page.getByRole('button', { name: 'Check out Net Guest' }).click();
  await expect(dialog(page)).toContainText('They were given 1 × Net');
  await dialog(page).getByRole('button', { name: 'Check out', exact: true }).click();
  await expect(page.getByText(/Net Guest is checked out/)).toBeVisible();
  await open(page, '/services?tab=bedding', 'Services');
  await expect(page.getByRole('region', { name: 'Net', exact: true })).toContainText('left of 20');

  // Bedding can go at any time, also when there is stock of it or a guest had it
  await open(page, '/settings', 'Settings');
  await page.getByRole('button', { name: 'Remove Net' }).click();
  await expect(dialog(page)).toContainText('New bookings and check-in won’t ask for it any more.');
  await page.screenshot({ path: `screens/${test.info().project.name}/remove-bedding.jpg`, type: 'jpeg', scale: 'css' });
  await dialog(page).getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByText('Net is removed')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rename Net' })).toHaveCount(0);
  for (const kind of ['Mattress', 'Pillow', 'Blanket']) {
    await page.getByRole('button', { name: `Remove ${kind}` }).click();
    await dialog(page).getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(page.getByText(`${kind} is removed`)).toBeVisible();
  }
  await expect(page.getByText('No bedding for this event')).toBeVisible();
  await open(page, '/bookings', 'Bookings');
  await expect(page.getByLabel('Guest’s name')).toBeVisible();
  await expect(page.getByText('Bedding given')).toHaveCount(0);
  await open(page, '/services?tab=bedding', 'Services');
  await expect(page.getByRole('region', { name: 'Net', exact: true })).toHaveCount(0);
  // Guests in this event still have some
  await expect(page.getByRole('region', { name: 'Pillow' })).toContainText('with guests');
  await page.screenshot({ path: `screens/${test.info().project.name}/bedding-gone.jpg`, type: 'jpeg', scale: 'css', fullPage: true });

  // An event that never had any
  await changeEvent(page, 'Youth shibir');
  await open(page, '/services?tab=bedding', 'Services');
  await expect(page.getByText('No bedding for this event')).toBeVisible();
  await open(page, '/bookings', 'Bookings');
  await expect(page.getByLabel('Guest’s name')).toBeVisible();
  await expect(page.getByText('Bedding given')).toHaveCount(0);
  await expect(page.getByLabel('Badge')).toHaveCount(0);
  await open(page, '/services?tab=bedding', 'Services');
  await page.screenshot({ path: `screens/${test.info().project.name}/no-bedding.jpg`, type: 'jpeg', scale: 'css' });
  await page.getByRole('main').getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
});

test('marks an important guest and their room, and asks before anyone else is added', async ({ page }) => {
  const shot = (name: string, fullPage = false) => page.screenshot({ path: `screens/${test.info().project.name}/${name}.jpg`, type: 'jpeg', scale: 'css', fullPage });
  await signInAs(page, 'Test Owner');
  await open(page, '/settings', 'Settings');
  await page.getByRole('textbox', { name: 'New badge' }).fill('Mukhya mehman');
  await page.getByRole('textbox', { name: 'New badge' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Remove Mukhya mehman' })).toBeVisible();

  // Vacant, so nothing is asked, and the family shares the badge
  await open(page, '/bookings', 'Bookings');
  await pickRoom(page, 'g203', 'G-203');
  await page.getByLabel('Guest’s name').fill('Star Guest');
  await choose(page.getByRole('main'), 'Badge', 'Mukhya mehman');
  await page.getByRole('button', { name: 'Add a family member' }).click();
  await page.getByLabel('Name of guest 2').fill('Star Son');
  await expect(page.getByRole('checkbox', { name: 'Same badge for everyone' })).toBeChecked();
  await shot('badge-form', true);
  await page.getByRole('button', { name: 'Check in 2 guests' }).click();
  await expect(page.getByText(/Star Guest and 1 more are checked in to G-203/)).toBeVisible();

  // The room says who is there before it is picked, and the question comes before anything is saved
  await page.getByRole('combobox', { name: 'Room', exact: true }).fill('M-204');
  await expect(page.getByRole('option', { name: /^M-204/ })).toContainText('VIP');
  await page.getByRole('option', { name: /^M-204/ }).click();
  await page.getByLabel('Guest’s name').fill('General Guest');
  await page.getByRole('button', { name: 'Check in', exact: true }).last().click();
  await expect(dialog(page)).toContainText('Share the room with this guest?');
  await expect(dialog(page)).toContainText(/Room M-204 is for .* \(VIP\).* Without a badge: General Guest/);
  await shot('badge-question');
  await dialog(page).getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByText(/General Guest is checked in/)).toHaveCount(0);
  await pickRoom(page, 'A-203', 'A-203');
  await page.getByRole('button', { name: 'Check in', exact: true }).last().click();
  await expect(page.getByText(/General Guest is checked in to A-203/)).toBeVisible();

  await open(page, '/occupancy', 'Occupancy');
  await expect(page.getByRole('button', { name: /^G-203/ })).toContainText('Mukhya mehman');
  // Only the tag tells them apart: the tiles look the same
  const look = (room: RegExp) => page.getByRole('button', { name: room }).evaluate(e => { const c = getComputedStyle(e); return [c.backgroundColor, c.borderColor, c.boxShadow]; });
  await page.mouse.move(0, 0);
  await expect.poll(async () => (await look(/^G-203/)).join()).toBe((await look(/^A-203/)).join());
  await shot('badge-rooms', true);
  await page.getByRole('button', { name: /^G-203/ }).click();
  await expect(dialog(page).getByRole('row', { name: /Star Son/ })).toContainText('Mukhya mehman');
  await shot('badge-room');
  await page.keyboard.press('Escape');

  // Another name shows wherever the old one did
  await open(page, '/settings', 'Settings');
  await expect(page.getByRole('button', { name: 'Remove Mukhya mehman' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Rename Mukhya mehman' }).click();
  await page.getByRole('textbox', { name: 'New name for Mukhya mehman' }).fill('Chief guest');
  await page.getByRole('button', { name: 'Save the new name of Mukhya mehman' }).click();
  await expect(page.getByText('Mukhya mehman is now called Chief guest')).toBeVisible();
  await open(page, '/guests', 'Guests');
  await showFilters(page);
  await choose(page.getByRole('main'), 'Badge', 'Chief guest');
  await expect(page.getByText('2 bookings found')).toBeVisible();
  await expect(page.getByRole('row', { name: /Star Guest/ })).toContainText('Chief guest');
  await shot('badge-guests');
});

test('changes many guests at once, for Owners only', async ({ page }) => {
  const phone = test.info().project.name === 'phone';
  const shot = (name: string) => page.screenshot({ path: `screens/${test.info().project.name}/${name}.jpg`, type: 'jpeg', scale: 'css' });
  await signInAs(page, 'Test Owner');
  await open(page, '/guests', 'Guests');
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('button', { name: 'Mass action' }).click();
  const bar = page.getByRole('form', { name: 'Mass action' });
  const everyone = page.getByRole('checkbox', { name: 'Select everyone on this page' });
  await expect(bar.getByRole('button', { name: 'Save' })).toBeDisabled();

  // The box for all of them, then a few by hand
  await everyone.check();
  await expect(bar).toContainText('50 guests selected');
  await expect(page.getByRole('row').getByRole('checkbox', { checked: true })).toHaveCount(phone ? 50 : 51);
  await bar.getByRole('button', { name: /^Select all 1\d\d$/ }).click();
  await expect(bar).toContainText(/1\d\d guests selected/);
  await bar.getByRole('button', { name: 'Select none' }).click();
  await expect(everyone).not.toBeChecked();

  // Everyone in a room gets a badge, and loses it again
  await page.getByRole('searchbox', { name: 'Name, phone or city' }).fill('');
  await showFilters(page);
  await page.getByRole('combobox', { name: 'Room', exact: true }).fill('A-102');
  await page.getByRole('option', { name: /^A-102/ }).click();
  await choose(page.getByRole('main'), 'Status', 'Checked In');
  await expect(page.getByText('3 bookings found')).toBeVisible();
  await everyone.check();
  await choose(bar, 'Action', 'Badge');
  await expect(bar.getByRole('button', { name: 'Save' })).toBeDisabled();
  await choose(bar, 'Badge', 'Speaker');
  await expect(bar).toContainText('3 guests will change');
  await shot('mass-badge');
  await bar.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('3 guests got the badge Speaker')).toBeVisible();
  await expect(page.getByRole('row').getByText('Speaker')).toHaveCount(3);
  await expect(bar).toContainText('Tick the guests to change');

  // A press on the row ticks it too, and one alone without a badge is asked about
  const rows = page.getByRole('row').filter({ has: page.getByRole('checkbox', { name: /^Select (?!everyone)/ }) });
  await rows.first().getByText(/^No\. \d+/).click();
  await expect(rows.first().getByRole('checkbox')).toBeChecked();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await choose(bar, 'Action', 'Badge');
  await choose(bar, 'Badge', 'None');
  await bar.getByRole('button', { name: 'Save' }).click();
  await expect(dialog(page)).toContainText('Share the room with this guest?');
  await dialog(page).getByRole('button', { name: 'Add anyway' }).click();
  await expect(page.getByText('1 guest without a badge now')).toBeVisible();

  // Out with one date; those who aren't staying are left alone
  await everyone.check();
  await choose(bar, 'Action', 'Check in');
  await expect(bar).toContainText('3 guests without a reservation stay as they are');
  await expect(bar.getByRole('button', { name: 'Save' })).toBeDisabled();
  await choose(bar, 'Action', 'Check out');
  await expect(bar.getByLabel('Check-out date', { exact: true })).not.toHaveValue('');
  await expect(bar).toContainText('3 guests will be checked out on');
  await shot('mass-check-out');
  await bar.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('3 guests checked out')).toBeVisible();
  await expect(page.getByText('0 bookings found')).toBeVisible();

  await page.getByRole('button', { name: 'Close mass action' }).click();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitem', { name: 'Switch test user' }).click();
  await signInAs(page, 'Test Editor');
  await open(page, '/guests', 'Guests');
  await expect(page.getByRole('button', { name: /^Edit / }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mass action' })).toHaveCount(0);
});

test('leaves badges and payments out of Room details, its Excel file and its print', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/room-details', 'Room details');
  const list = page.getByRole('main').getByRole('table');
  const heads = async () => {
    const file = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Excel' }).click();
    return (await readSheet(await (await file).path()))[0];
  };
  const show = page.getByRole('group', { name: 'Show in the list' });
  await expect(list.getByText('VIP', { exact: true }).and(page.locator('[translate=no]')).first()).toBeVisible();
  await expect(list.getByText(/^₹500 not paid$/).filter({ visible: true }).first()).toBeVisible();
  expect(await heads()).toEqual(expect.arrayContaining(['Badge', 'Price', 'Amount paid', 'Still to pay']));
  await page.screenshot({ path: `screens/${test.info().project.name}/room-details-all.jpg`, type: 'jpeg', scale: 'css' });

  await show.getByRole('button', { name: 'Payment' }).click();
  await expect(list.getByText(/not paid$/)).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'Payment' })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Any payment' })).toHaveCount(0);
  const without = await heads();
  expect(without).toContain('Badge');
  for (const head of ['Price', 'Amount paid', 'Still to pay']) expect(without).not.toContain(head);

  await show.getByRole('button', { name: 'Badge' }).click();
  await expect(list.locator('[translate=no]')).toHaveCount(0);
  expect(await heads()).not.toContain('Badge');
  await page.screenshot({ path: `screens/${test.info().project.name}/room-details-less.jpg`, type: 'jpeg', scale: 'css' });
  // It stays that way on this device
  await page.reload();
  await expect(show.getByRole('button', { name: 'Payment' })).toHaveAttribute('aria-pressed', 'false');
  await show.getByRole('button', { name: 'Payment' }).click();
  await expect(list.getByText(/not paid$/).first()).toBeAttached();
});

test('counts beds by date once an event switches that on', async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: `screens/${info.project.name}/${name}.jpg`, fullPage: true, type: 'jpeg', quality: 60, scale: 'css' });
  const day = (n: number) => showDate(addDays(today(), n));
  const type = async (label: string, value: string) => { await page.getByLabel(label, { exact: true }).fill(value); await page.getByLabel(label, { exact: true }).press('Tab'); };
  const reserve = async (name: string, from: number, to: number) => {
    await type('Arrives on', day(from));
    await type('Leaves on', day(to));
    await pickRoom(page, 'a203', 'A-203');
    await page.getByLabel('Guest’s name').fill(name);
    await page.getByRole('button', { name: 'Save reservation' }).click();
  };
  await signInAs(page, 'Test Owner');
  await open(page, '/occupancy', 'Occupancy');
  await expect(page.getByLabel('Beds on')).toHaveCount(0);
  const beds = Number(/of (\d+) beds/.exec(await page.getByRole('button', { name: /^A-203/ }).innerText())![1]);
  await open(page, '/settings', 'Settings');
  const toggle = page.getByRole('switch', { name: 'Count beds by date' });
  await expect(toggle).not.toBeChecked();
  await page.getByText('Count beds by date').click();
  await expect(page.getByText('Beds are counted by date now')).toBeVisible();
  await shot('beds-by-date-setting');

  // A room that is full next week is still free today
  await open(page, '/bookings?tab=reservations', 'Bookings');
  for (let i = 0; i < beds; i++) {
    await reserve(`Next Week ${'ABCDEFGH'[i]}`, 7, 9);
    await expect(page.getByText(new RegExp(`Next Week ${'ABCDEFGH'[i]} is booked into A-203`))).toBeVisible();
  }
  await reserve('One Too Many', 8, 10);
  await expect(page.getByText(`Room A-203 is full on ${day(8)} (${beds} of ${beds} beds taken)`)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByText(`${beds} of ${beds} beds taken on ${day(8)}, so you’ll be asked before adding more`)).toBeVisible();
  await shot('beds-by-date-form');
  await type('Arrives on', day(9));
  await expect(page.getByText(`0 of ${beds} beds taken on ${day(9)}`)).toBeVisible();

  await open(page, '/occupancy', 'Occupancy');
  const room = page.getByRole('button', { name: /^A-203/ });
  await expect(room).toContainText('Vacant');
  await expect(room).toContainText(`${beds} more on other days`);
  await type('Beds on', day(7));
  await expect(room).toContainText('Full');
  await shot('beds-by-date-occupancy');
  await page.getByRole('button', { name: 'Today', exact: true }).last().click();
  await room.click();
  await expect(dialog(page).getByText('This room is empty', { exact: true })).toBeVisible();
  await expect(dialog(page).getByRole('heading', { name: /On other days/ })).toBeVisible();
  await expect(dialog(page)).toContainText('Next Week A');
  await shot('beds-by-date-room');

  // Off again: they take their beds right away
  await open(page, '/settings', 'Settings');
  await page.getByText('Count beds by date').click();
  await expect(page.getByText('Every booking takes a bed right away now')).toBeVisible();
  await open(page, '/occupancy', 'Occupancy');
  await expect(page.getByLabel('Beds on')).toHaveCount(0);
  await expect(room).toContainText('Full');
});

test('shows closed rooms by themselves', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/occupancy', 'Occupancy');
  const tiles = page.getByRole('main').getByRole('button', { name: /^[A-Z]-\d{3}/ });
  await expect(tiles).toHaveCount(27);
  await showFilters(page);
  await page.getByRole('button', { name: 'Show closed rooms' }).click();
  await expect(tiles).toHaveCount(1);
  await expect(tiles).toContainText(/A-205.*Closed/);
  await page.getByRole('button', { name: 'Show closed rooms' }).click();
  await expect(tiles).toHaveCount(27);
  await expect(page.getByRole('button', { name: /^A-205/ })).toHaveCount(0);
});

test('an event can only be looked at after its last day', async ({ page }) => {
  const shot = (name: string) => page.screenshot({ path: `screens/${test.info().project.name}/${name}.jpg`, type: 'jpeg', scale: 'css' });
  await signInAs(page, 'Test Owner');
  await open(page, '/events', 'Events');
  await page.getByRole('button', { name: 'Edit Test event' }).click();
  const day = new Date(Date.now() + 5.5 * 3_600_000 - 86_400_000).toISOString().slice(0, 10).split('-').reverse().join('/');
  await dialog(page).getByLabel('Last day', { exact: true }).fill(day);
  await dialog(page).getByRole('button', { name: /^Save/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(/^This event ended on/)).toBeVisible();

  // Every button that changes something is off; looking, saving and printing go on
  const main = page.getByRole('main');
  const off = async (path: string, heading: string, names: (string | RegExp)[]) => {
    await open(page, path, heading);
    for (const name of names) await expect(main.getByRole('button', { name }).first(), `${path} ${name}`).toBeDisabled();
  };
  await off('/', 'Today', ['New booking', /^Check out /]);
  await off('/bookings', 'Bookings', ['Import', /^Check in$/, /^Check out /, 'Add a family member']);
  await expect(page.getByLabel('Guest’s name')).toBeDisabled();
  await shot('over-bookings');
  await off('/services', 'Services', ['New ticket', /^Edit the ticket/, /^Delete the ticket/]);
  await off('/services?tab=bedding', 'Services', ['Add stock', 'Edit First stock', /^Mark as returned/]);
  await off('/guests', 'Guests', ['Mass action', /^Edit /, /^Delete /]);
  await expect(main.getByRole('button', { name: 'Excel' })).toBeEnabled();
  await main.getByText(/^No\. \d+/).first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await shot('over-guests');
  await off('/rooms', 'Rooms', ['Import', 'Add room', /^Edit room/, /^Delete room/]);
  await off('/staff', 'Staff', ['Add person', /^Edit /, /^Remove /]);
  await off('/settings', 'Settings', ['Rename General', 'Save UPI ID']);
  await expect(main.getByRole('textbox', { name: 'New badge' })).toBeDisabled();
  await expect(main.getByRole('button', { name: 'Dark', exact: true })).toBeEnabled();
  await open(page, '/occupancy', 'Occupancy');
  await main.getByRole('button', { name: /^G-103/ }).click();
  await expect(dialog(page).getByRole('button', { name: 'Add a guest' })).toBeDisabled();
  await expect(dialog(page).getByRole('button', { name: /^Check out/ })).toBeDisabled();
  await shot('over-room');
  await page.keyboard.press('Escape');

  // A later last day opens it again
  await page.getByRole('main').getByRole('link', { name: 'Events' }).click();
  await page.getByRole('button', { name: 'Edit Test event' }).click();
  await dialog(page).getByLabel('Last day', { exact: true }).fill('31/12/2099');
  await dialog(page).getByRole('button', { name: /^Save/ }).click();
  await expect(page.getByText(/^This event ended on/)).toHaveCount(0);
  await open(page, '/staff', 'Staff');
  await expect(main.getByRole('button', { name: 'Add person' })).toBeEnabled();
});

test('opens the account menu from the top right, by mouse and by keyboard', async ({ page }) => {
  await signInAs(page, 'Test Editor');
  await open(page, '/guests', 'Guests');
  const button = page.getByRole('button', { name: 'Your account' });
  const box = (await button.boundingBox())!;
  expect(box.x + box.width).toBeGreaterThan(page.viewportSize()!.width - 45);
  await button.click();
  const menu = page.getByRole('menu', { name: 'Your account' });
  await expect(menu).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('Test Editor', { exact: true })).toBeVisible();
  await page.screenshot({ path: `screens/${test.info().project.name}/account.jpg`, type: 'jpeg', scale: 'css' });
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(button).toBeFocused();
  await button.click();
  await page.getByRole('heading', { level: 1 }).click();
  await expect(menu).toHaveCount(0);
});

test('lifts a room under the pointer', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'a phone has no pointer');
  await signInAs(page, 'Test Owner');
  await open(page, '/occupancy', 'Occupancy');
  const room = page.getByRole('button', { name: /^A-102/ });
  await room.evaluate(e => e.scrollIntoView({ block: 'center' }));
  await expect(room).toBeInViewport({ ratio: .99 });
  const { x, y, width, height } = (await room.boundingBox())!;
  expect(await room.evaluate(e => getComputedStyle(e).boxShadow)).toBe('none');
  // Also at the lower edge, where the card moves away from the pointer
  for (const at of [height / 2, height - 1]) {
    await page.mouse.move(0, 0);
    await expect.poll(async () => (await room.boundingBox())!.y).toBe(y);
    await page.mouse.move(x + width / 2, y + at);
    await expect.poll(async () => (await room.boundingBox())!.y).toBe(y - 4);
    await page.waitForTimeout(400);
    expect((await room.boundingBox())!.y).toBe(y - 4);
    expect(await room.evaluate(e => getComputedStyle(e).boxShadow)).not.toBe('none');
  }
  await page.screenshot({ path: `screens/${info.project.name}/tile.jpg`, type: 'jpeg', scale: 'css' });
});

test('lists what was paid line by line, with names', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/rooms', 'Rooms');
  await page.getByRole('button', { name: 'Add room' }).click();
  await dialog(page).getByLabel('Room number').fill('Bullet-1');
  await dialog(page).getByText('Charge for this room').click();
  await dialog(page).getByLabel('Price per guest').fill('100');
  await dialog(page).getByRole('button', { name: 'Save room' }).click();
  await expect(page.getByRole('row', { name: /Bullet-1/ })).toBeVisible();
  await open(page, '/bookings', 'Bookings');
  await pickRoom(page, 'bullet1', 'Bullet-1');
  await page.getByLabel('Guest’s name').fill('Bullet Guest');
  await page.getByRole('button', { name: 'Check in', exact: true }).last().click();
  await expect(page.getByText(/Bullet Guest is checked in/)).toBeVisible();
  await open(page, '/occupancy', 'Occupancy');
  const pay = async (amount: string, rest: string, save: string) => {
    await dialog(page).getByRole('button', { name: /not paid$/ }).click();
    await dialog(page).getByLabel('Amount received').fill(amount);
    await dialog(page).getByRole('button', { name: rest }).click();
    await dialog(page).getByRole('button', { name: save }).click();
    await expect(dialog(page)).toContainText('Room Bullet-1');
  };
  await page.getByRole('button', { name: /^Bullet-1/ }).click();
  await pay('34', 'They pay later', 'Save part payment');
  await pay('0', 'Discount', 'Mark as paid');
  await dialog(page).getByRole('button', { name: 'Edit Bullet Guest’s booking' }).click();
  const lines = dialog(page).getByRole('list', { name: 'Who did what' }).getByRole('listitem');
  await expect(lines).toHaveText([/^₹34 by cash, [\d/]+, taken by Test Owner\s*$/, /^₹66 discount, [\d/]+, given by Test Owner\s*$/, 'Added by Test Owner']);
  await lines.last().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `screens/${test.info().project.name}/bullets.jpg`, type: 'jpeg', scale: 'css' });
});

test('opens a guest from any place on their row', async ({ page, isMobile }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/guests', 'Guests');
  const row = page.locator('tbody tr').filter({ hasText: 'Checked In' }).first();
  await expect(row.locator('td[data-label=Days]')).toHaveText(/^[1-9]\d*$/);
  if (!isMobile) {
    const color = () => row.evaluate(e => getComputedStyle(e).backgroundColor);
    const before = await color();
    await row.locator('td[data-label=Room]').hover();
    await expect.poll(color).not.toBe(before);
    await page.screenshot({ path: `screens/${test.info().project.name}/guest-row.jpg`, type: 'jpeg', scale: 'css' });
  }
  await row.locator('td[data-label=Room]').click();
  await expect(dialog(page).getByRole('button', { name: 'Save changes' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Its buttons still do their own work
  await row.getByRole('button', { name: /^Delete / }).click();
  await expect(dialog(page)).toContainText('It leaves Guests and the reports');
  await expect(page.getByRole('dialog')).toHaveCount(1);
});

test('changes between light and dark with one press, on any page', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  const html = page.locator('html');
  await open(page, '/occupancy', 'Occupancy');
  await expect(html).not.toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Change to dark' }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.screenshot({ path: `screens/${test.info().project.name}/theme.jpg`, type: 'jpeg', scale: 'css' });
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  // Settings shows the same choice
  await open(page, '/settings', 'Settings');
  await expect(page.getByRole('button', { name: 'Dark', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Change to light' }).click();
  await expect(html).not.toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Light', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('shows the date beside Today', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/', 'Today');
  const title = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
  const date = (await page.locator('h1 + p').boundingBox())!;
  expect(date.x).toBeGreaterThan(title.x + title.width);
  expect(date.y).toBeGreaterThan(title.y);
  expect(date.y + date.height).toBeLessThanOrEqual(title.y + title.height + 2);
});

test('suggests cities, and asks about a wrong spelling', async ({ page }) => {
  await signInAs(page, 'Test Front Desk');
  await open(page, '/bookings', 'Bookings');
  const city = page.getByRole('combobox', { name: 'City' });
  await city.fill('ra');
  await page.getByRole('option', { name: 'Rajkot' }).click();
  await expect(city).toHaveValue('Rajkot');
  await expect(page.getByRole('option')).toHaveCount(0);
  await city.fill('Ahmdabad');
  await expect(page.getByRole('option', { name: 'Ahmedabad' })).toBeVisible();
  await page.getByLabel('Guest’s name').fill('City Guest');
  await page.getByRole('button', { name: 'Ahmedabad' }).click();
  await expect(city).toHaveValue('Ahmedabad');
  await expect(page.getByText('Did you mean')).toHaveCount(0);
  // A city that nobody came from yet is fine too
  await city.fill('Newgaam');
  await page.getByLabel('Guest’s name').click();
  await expect(city).toHaveValue('Newgaam');
});

test('takes a part of the price now and the rest at check-out', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/bookings', 'Bookings');
  await pickRoom(page, 'g101', 'G-101');
  await page.getByLabel('Guest’s name').fill('Part Payer');
  const payment = page.getByRole('group', { name: 'Payment' });
  await payment.getByText('Payment received').click();
  await payment.getByLabel('Amount received').fill('200');
  await expect(payment.getByRole('button', { name: 'They pay later' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Check in', exact: true }).last().click();
  await expect(page.getByText(/^Booking \d+, room G-101, ₹200 paid/)).toBeVisible();
  const words = new URL((await page.getByRole('link', { name: 'Send receipt' }).getAttribute('href'))!).searchParams.get('text')!;
  expect(words).toContain('Paid: ₹200 (Cash)\nStill to pay: ₹300');

  await open(page, '/reports', 'Reports');
  const coming = page.getByRole('region', { name: 'Still to receive' }).getByRole('row', { name: /^At check-out/ });
  await expect(coming).toContainText('₹200');
  const before = Number((await coming.getByRole('cell').nth(2).innerText()).replace(/\D/g, ''));

  await open(page, '/bookings', 'Bookings');
  await page.getByRole('searchbox', { name: 'Name, room, city or phone' }).fill('Part Payer');
  const row = page.getByRole('listitem').filter({ hasText: 'Part Payer' });
  await expect(row).toContainText('Paid ₹200');
  await expect(row).toContainText('₹300 not paid');
  await page.getByRole('button', { name: 'Check out Part Payer' }).click();
  await expect(dialog(page)).toContainText('₹300 left to pay, ₹200 is paid already');
  await dialog(page).getByText('Payment received').click();
  await expect(dialog(page).getByLabel('Amount received')).toHaveValue('300');
  await dialog(page).getByRole('button', { name: 'UPI' }).click();
  await dialog(page).getByRole('button', { name: 'Check out', exact: true }).click();
  await expect(page.getByText('Part Payer is checked out')).toBeVisible();

  await open(page, '/reports', 'Reports');
  await expect.poll(async () => Number((await page.getByRole('region', { name: 'Still to receive' }).getByRole('row', { name: /^At check-out/ }).getByRole('cell').nth(2).innerText()).replace(/\D/g, ''))).toBe(before - 300);
  await open(page, '/guests', 'Guests');
  await page.getByRole('searchbox', { name: 'Name, phone or city' }).fill('Part Payer');
  await page.getByRole('button', { name: 'Edit Part Payer’s booking' }).click();
  await expect(dialog(page).getByLabel('Amount received')).toHaveValue('500');
  await expect(dialog(page).getByRole('list', { name: 'Who did what' }).getByRole('listitem')).toHaveText([/^₹200 by cash, .*, taken by Test Owner\s*$/, /^₹300 by UPI, .*, taken by Test Owner\s*$/, 'Added by Test Owner']);
});

test('finds bookings by room, room type and city, a page at a time', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/guests', 'Guests');
  const top = page.getByRole('navigation', { name: 'Pages of this list' });
  await expect(top).toContainText(/Page 1 of \d+, \d+ in all/);
  await expect(top.getByRole('button', { name: 'Previous' })).toBeDisabled();
  const first = await page.locator('tbody tr').first().innerText();
  await top.getByRole('button', { name: 'Next' }).click();
  await expect(top).toContainText('Page 2 of');
  await expect(page.locator('tbody tr').first()).not.toHaveText(first);
  await top.getByRole('button', { name: 'Previous' }).click();
  await expect(top).toContainText('Page 1 of');

  await showFilters(page);
  const field = (name: string) => page.getByRole('combobox', { name, exact: true });
  await field('City').click();
  expect(await page.getByRole('option').count()).toBeGreaterThan(5);
  await field('City').fill('sur');
  await expect(page.getByRole('option')).toHaveText(['Surat']);
  await field('City').press('Enter');
  await expect(field('City')).toHaveValue('Surat');
  await expect(page.getByText(/bookings found/)).toBeVisible();
  for (const cell of await page.locator('td[data-label=City]').allInnerTexts()) expect(cell).toContain('Surat');
  await field('City').click();
  await page.getByRole('option', { name: 'Any city' }).click();
  await expect(field('City')).toHaveValue('');

  await field('Room').click();
  await field('Room').fill('a101');
  await page.getByRole('option', { name: /^A-101/ }).click();
  await expect(page.locator('td[data-label=Room]').first()).toHaveText('A-101');
  await expect.poll(async () => new Set(await page.locator('td[data-label=Room]').allInnerTexts()).size).toBe(1);
  await page.getByRole('button', { name: /^Clear/ }).filter({ visible: true }).click();
  await choose(page, 'Room type', 'VIP');
  await expect(page.getByText(/bookings? found/)).toBeVisible();
  await expect.poll(async () => (await page.locator('td[data-label=Room]').allInnerTexts()).every(n => n.startsWith('G-1'))).toBe(true);

  // The old address of this page still works
  await page.goto('./#/history');
  await expect(page).toHaveURL(/#\/guests$/);
});

test('a press outside a popup closes it', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/rooms', 'Rooms');
  const popup = page.getByRole('dialog', { name: 'Add a room' });
  await page.getByRole('button', { name: 'Add room' }).click();
  // Inside, or from inside to outside, it stays
  await popup.getByRole('heading', { name: 'Add a room' }).click();
  await popup.getByLabel('Building').hover();
  await page.mouse.down();
  await page.mouse.move(8, 8);
  await page.mouse.up();
  await expect(popup).toBeVisible();
  // With a list open, the first press closes only the list
  await popup.getByRole('combobox', { name: 'Type', exact: true }).click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.mouse.click(8, 8);
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(popup).toBeVisible();
  await page.mouse.click(8, 8);
  await expect(popup).toHaveCount(0);
  // A question that opens over another popup closes alone
  await page.getByRole('button', { name: /^Delete room/ }).first().click();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.mouse.click(8, 8);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('checks a family in together, takes one UPI payment, and follows their bedding', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/settings', 'Settings');
  await page.getByLabel('UPI ID', { exact: true }).fill('testaccount@examplebank');
  await page.getByLabel('Name on the account').fill('Test Trust');
  await page.getByRole('button', { name: 'Save UPI ID' }).click();
  await expect(page.getByRole('img', { name: 'Test QR code for ₹1' })).toBeVisible();

  await open(page, '/rooms', 'Rooms');
  await page.getByRole('button', { name: 'Add room' }).click();
  await dialog(page).getByLabel('Room number').fill('Fam-1');
  await dialog(page).getByText('Charge for this room').click();
  await dialog(page).getByLabel('Price per guest').fill('500');
  await dialog(page).getByRole('button', { name: 'Save room' }).click();
  await expect(page.getByRole('row', { name: /Fam-1/ })).toBeVisible();

  await open(page, '/bookings', 'Bookings');
  await pickRoom(page, 'fam1', 'Fam-1');
  await page.getByLabel('Guest’s name').fill('Mehul Shah');
  for (const [n, name] of [[2, 'Nita Shah'], [3, 'Om Shah']] as const) {
    await page.getByRole('button', { name: 'Add a family member' }).click();
    await page.getByLabel(`Name of guest ${n}`).fill(name);
  }
  await choose(page.getByRole('group', { name: 'Family member 3' }), 'Age group', 'Child');
  // Letters and an eleventh digit never get in, and +91 falls away
  const phone = page.getByLabel('Phone', { exact: true });
  await phone.first().pressSequentially('98a7 65432109');
  await expect(phone.first()).toHaveValue('9876543210');
  await phone.first().fill('+91 98765 43210');
  await expect(phone.first()).toHaveValue('9876543210');
  await expect(phone).toHaveCount(1);
  await page.getByRole('checkbox', { name: /^Same phone number for everyone/ }).uncheck();
  await expect(phone).toHaveCount(3);
  await page.getByRole('group', { name: 'Family member 2' }).getByLabel('Phone').fill('91234 56780');
  await page.getByRole('button', { name: 'One pillow more' }).click();
  await page.getByRole('button', { name: 'One pillow more' }).click();
  await expect(page.getByText(/^Left to give: /)).toBeVisible();
  const payment = page.getByRole('group', { name: 'Payment' });
  await payment.getByText('Payment received').click();
  await expect(payment.getByLabel('Amount received')).toHaveValue('1500');
  await payment.getByRole('button', { name: 'UPI' }).click();
  await expect(payment.getByRole('img', { name: 'UPI QR code for ₹1,500' })).toBeVisible();
  await page.getByRole('button', { name: 'Check in 3 guests' }).click();
  await expect(page.getByText('Mehul Shah and 2 more are checked in to Fam-1')).toBeVisible();

  // One receipt for all of them, with everything already written
  const receipt = new URL((await page.getByRole('link', { name: 'Send receipt' }).getAttribute('href'))!);
  expect(receipt.pathname).toBe('/919876543210');
  const words = receipt.searchParams.get('text')!;
  for (const part of ['Test event', 'Mehul Shah, Nita Shah, Om Shah', 'Fam-1', '₹1,500 (UPI)']) expect(words).toContain(part);
  expect(words).not.toContain('Still to pay');

  await page.getByRole('searchbox', { name: 'Name, room, city or phone' }).fill('Fam-1');
  const guests = page.getByRole('listitem').filter({ hasText: 'Shah' });
  await expect(guests).toHaveCount(3);
  await expect(guests.filter({ hasText: 'Nita Shah' })).toContainText('9123456780');
  await expect(page.getByText(/^Family of/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Check out Mehul Shah' }).click();
  await expect(dialog(page)).toContainText('Nita Shah');
  for (const name of [/^Nita Shah/, /^Om Shah/]) await expect(dialog(page).getByRole('checkbox', { name })).toBeChecked();
  await dialog(page).getByText('All bedding is back').click();
  await dialog(page).getByRole('button', { name: 'One pillow less' }).click();
  await dialog(page).getByRole('button', { name: 'Check out', exact: true }).click();
  await expect(page.getByText('Mehul Shah and 2 others are checked out')).toBeVisible();
  await expect(guests).toHaveCount(0);

  await open(page, '/services?tab=bedding', 'Services');
  const owes = page.getByRole('listitem').filter({ hasText: 'Mehul Shah' });
  await expect(owes).toContainText('1 × Pillow');
  await owes.getByRole('button', { name: /^Mark as returned/ }).click();
  await expect(owes).toHaveCount(0);
  // More stock comes in: it is a lot of its own, added to what was there
  const blankets = page.getByRole('region', { name: 'Blanket' });
  await expect(blankets).toContainText('left of 80');
  await page.getByRole('button', { name: 'Add stock' }).click();
  await dialog(page).getByLabel('Blanket').fill('50');
  await expect(dialog(page)).toContainText('130 in all');
  await dialog(page).getByLabel('Note (optional)').fill('From Anand');
  await dialog(page).getByRole('button', { name: 'Add stock' }).click();
  await expect(blankets).toContainText('left of 130');
  const lot = page.getByRole('row', { name: /^Lot 4/ });
  await expect(lot).toContainText('+50');
  await expect(lot).toContainText('From Anand');
  await lot.getByRole('button', { name: 'Edit Lot 4' }).click();
  await dialog(page).getByLabel('Blanket').fill('70');
  await dialog(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(blankets).toContainText('left of 150');
  await page.getByRole('button', { name: 'Delete Lot 4' }).click();
  await dialog(page).getByRole('button', { name: 'Delete stock' }).click();
  await expect(blankets).toContainText('left of 80');
});

test('copies the rooms into a new event', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/events', 'Events');
  await page.getByRole('button', { name: 'Add event' }).click();
  await dialog(page).getByLabel('Event name').fill('Mahotsav again');
  await dialog(page).getByLabel('Place').fill('Loyadham');
  await dialog(page).getByLabel('First day', { exact: true }).fill('10/02/2027');
  await dialog(page).getByLabel('Last day', { exact: true }).fill('14/02/2027');
  await choose(dialog(page), 'Rooms', 'Copy from Test event');
  await dialog(page).getByText('Copy the staff too').click();
  await dialog(page).getByRole('button', { name: 'Add event' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Rooms' })).toBeVisible();
  await expect(page.getByRole('row', { name: /^G-101/ })).toContainText('₹');
  await open(page, '/staff', 'Staff');
  await expect(page.getByText('Ketan Bhatt')).toBeVisible();
  await open(page, '/guests', 'Guests');
  await expect(page.getByText('No bookings yet')).toBeVisible();
});

test('takes rooms and guests from Excel, and gives lists back', async ({ page }) => {
  const xlsx = (name: string, rows: (string | number | Date)[][]) => writeExcel(rows.map(r => r.map(value => (value instanceof Date ? { value, type: Date, format: 'dd/mm/yyyy' } : { value })))).toBuffer()
    .then(buffer => ({ name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer }));
  await signInAs(page, 'Test Owner');
  await open(page, '/rooms', 'Rooms');
  await page.getByRole('button', { name: 'Import' }).click();
  const example = page.waitForEvent('download');
  await dialog(page).getByRole('button', { name: 'Get the example file' }).click();
  expect((await readSheet(await (await example).path()))[0]).toContain('Room number');
  const file = dialog(page).locator('input[type=file]');
  await file.setInputFiles(await xlsx('rooms.xlsx', [['Room no', 'BEDS', 'Building', 'Price'], ['XL-1', 3, 'Excel Bhavan', 250], ['XL-2', 'three', 'Excel Bhavan', 0]]));
  await dialog(page).getByRole('button', { name: 'Add 2 rooms' }).click();
  await expect(dialog(page).getByRole('alert')).toContainText('Row 3: Beds must be a whole number');
  await file.setInputFiles(await xlsx('rooms.xlsx', [['Room no', 'BEDS', 'Building', 'Price'], ['XL-1', 3, 'Excel Bhavan', 250], ['XL-2', 1, 'Excel Bhavan', 0]]));
  await dialog(page).getByRole('button', { name: 'Add 2 rooms' }).click();
  await expect(page.getByText('2 rooms added')).toBeVisible();
  await expect(page.getByRole('row', { name: /XL-1/ })).toContainText('₹250');

  await open(page, '/bookings', 'Bookings');
  await page.getByRole('button', { name: 'Import' }).click();
  const soon = new Date(`${new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)}T00:00:00Z`);
  await dialog(page).locator('input[type=file]').setInputFiles(await xlsx('guests.xlsx', [['Room', 'Name', 'Gender', 'Phone', 'Arrives on', 'Family'],
    ['XL-1', 'Excel Asha', 'f', 9876543210, soon, 'Shah'], ['XL-1', 'Excel Bharat', 'M', '', soon, 'Shah']]));
  await dialog(page).getByRole('button', { name: 'Add 2 guests' }).click();
  await expect(page.getByText('2 guests added')).toBeVisible();
  await open(page, '/bookings?tab=reservations', 'Bookings');
  await page.getByRole('searchbox', { name: 'Name, room, city or phone' }).fill('Excel Asha');
  await expect(page.getByRole('button', { name: 'Check in Excel Asha' })).toBeVisible();

  await open(page, '/guests', 'Guests');
  await page.getByRole('searchbox', { name: 'Name, phone or city' }).fill('Excel');
  await expect(page.getByText('2 bookings found')).toBeVisible();
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Excel', exact: true }).click();
  const [head, ...rows] = await readSheet(await (await saved).path());
  expect(rows.map(row => row[head.indexOf('Guest name')])).toEqual(expect.arrayContaining(['Excel Asha', 'Excel Bharat']));
  expect(rows).toHaveLength(2);
  for (const [path, heading] of [['/rooms', 'Rooms'], ['/guests', 'Guests'], ['/staff', 'Staff'], ['/reports', 'Reports'], ['/room-details', 'Room details']] as const) {
    await open(page, path, heading);
    const list = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Excel', exact: true }).click();
    expect((await readSheet(await (await list).path())).length, path).toBeGreaterThan(3);
  }
});

test('reminds Owners of a backup until they save one', async ({ page }) => {
  await signInAs(page, 'Test Front Desk');
  await expect(page.getByText('Beds free')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Backup' })).toHaveCount(0);
  await page.evaluate(() => localStorage.removeItem('utara-session'));
  await page.goto('about:blank');
  await signInAs(page, 'Test Owner');
  const note = page.getByRole('region', { name: 'Backup' });
  await expect(note).toContainText('This event has no backup yet');
  const saved = page.waitForEvent('download');
  await note.getByRole('button', { name: /^Save a backup/ }).click();
  await saved;
  await expect(page.getByText(/is in your downloads$/)).toBeVisible();
  await expect(note).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Beds free')).toBeVisible();
  await expect(note).toHaveCount(0);
});

test('keeps a whole event in one Excel file', async ({ page }, info) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/events', 'Events');
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Backup/ }).first().click();
  const file = await saved;
  expect(file.suggestedFilename()).toMatch(/ backup, \d{4}-\d\d-\d\d\.xlsx$/);
  await expect(page.getByText(/^The backup of .* is in your downloads$/)).toBeVisible();
  const sheets = await readExcel(await file.path());
  expect(sheets.map(x => x.sheet)).toEqual(['Event', 'Rooms', 'Guests', 'Payments', 'Services', 'Bedding', 'Staff', 'Users']);
  const of = (name: string) => { const [head, ...rows] = sheets.find(x => x.sheet === name)!.data; return rows.map(row => Object.fromEntries(head.map((h, i) => [String(h), row[i]]))); };
  const about = Object.fromEntries(of('Event').map(x => [String(x.Event), x.Details]));
  expect(of('Rooms')).toHaveLength(about.Rooms as number);
  expect(of('Guests')).toHaveLength(about.Bookings as number);
  expect(of('Payments').reduce((n, x) => n + Number(x['Amount paid']), 0)).toBe(about.Received);
  expect(new Set(of('Guests').map(x => x.Status))).toContain('Checked Out');
  // It's offered once more before an event goes
  await page.getByRole('button', { name: /^Delete / }).last().click();
  await page.screenshot({ path: `screens/${info.project.name}/delete-event.jpg`, type: 'jpeg', quality: 60, scale: 'css' });
  const again = page.waitForEvent('download');
  await dialog(page).getByRole('button', { name: /^Save a backup/ }).click();
  await again;
});

test('takes a room request from the public page and approves it', async ({ page, isMobile }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/requests', 'Requests');
  await expect(page.getByText('No requests yet')).toBeVisible();
  await page.getByRole('button', { name: 'Form and link' }).click();
  await page.getByText('Let guests ask for a room online').click();
  const link = await page.getByRole('link', { name: 'See the page' }).getAttribute('href');

  // Signed out, as a guest would be
  await page.evaluate(() => localStorage.removeItem('utara-session'));
  await page.goto('about:blank');
  await page.goto(link!);
  await expect(page.getByRole('heading', { level: 1, name: 'Test event' })).toBeVisible();
  await expect(page.getByText('Ask for a room')).toHaveCount(0);
  await expect(page.getByText(/^(Kind of room|Room)$/)).toHaveCount(0);
  await page.getByLabel('Your name').fill('Public Guest');
  await choose(page, 'Gender', 'Female');
  await page.getByRole('button', { name: 'Add a family member' }).click();
  await page.getByLabel('Name of guest 2').fill('Public Child');
  await choose(page.getByRole('group', { name: 'Family member 2' }), 'Relation to you', 'Son');
  await choose(page.getByRole('group', { name: 'Family member 2' }), 'Age group', 'Child');
  await page.getByLabel('Phone', { exact: true }).fill('99999 88888');
  await page.getByRole('button', { name: 'Open the calendar for Arrives on' }).click();
  await page.getByRole('button', { name: 'Today' }).click();
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Your request is sent')).toBeVisible();

  await signInAs(page, 'Test Front Desk');
  await open(page, '/', 'Today');
  // The menu says that one waits
  await expect(page.getByRole('navigation', { name: isMobile ? 'Main pages' : 'Pages', exact: true }).getByRole(isMobile ? 'button' : 'link', { name: isMobile ? /More$/ : 'Requests' })).toContainText(isMobile ? 'waiting' : '1 new');
  await page.getByRole('link', { name: '1 new room request is waiting' }).click();
  await page.getByRole('button', { name: 'Approve Public Guest’s request' }).click();
  await pickRoom(page, 's201', 'S-201');
  await dialog(page).getByRole('button', { name: 'Reserve 2 beds' }).click();
  await expect(page.getByText('Public Guest has a bed in S-201')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Send receipt' })).toBeVisible();
  // It's under Approved now, and the desk can't change the form
  await page.getByRole('button', { name: /^New/ }).click();
  await expect(page.getByText('No new requests')).toBeVisible();
  await page.getByRole('button', { name: /^Approved/ }).click();
  await expect(page.getByRole('region', { name: 'Requests' })).toContainText('Public Guest');
  await page.getByRole('searchbox', { name: 'Name, phone or city' }).fill('nobody');
  await expect(page.getByText('No request matches')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Form and link' })).toHaveCount(0);
  await page.goto('./#/bookings?tab=requests'); // an old link
  await expect(page.getByRole('heading', { level: 1, name: 'Requests' })).toBeVisible();
  await open(page, '/bookings?tab=reservations', 'Bookings');
  await page.getByRole('searchbox', { name: 'Name, room, city or phone' }).fill('Public');
  await expect(page.getByRole('button', { name: /^Check in Public/ })).toHaveCount(2);

  await expect(page.getByText('Let guests ask for a room online')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Requests' }).filter({ visible: true })).toHaveCount(isMobile ? 0 : 1);
  await expect(page.getByText(/^\d+ (new|waiting)$/)).toHaveCount(0);
});

test('an Owner chooses what the request form asks', async ({ page }, info) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/requests?tab=form', 'Requests');
  await page.getByText('Let guests ask for a room online').click();
  const link = (await page.getByRole('link', { name: 'See the page' }).getAttribute('href'))!;
  await expect(page.getByRole('link', { name: 'Share by email' })).toHaveAttribute('href', new RegExp(`^mailto:.*${encodeURIComponent('#/request/')}`));
  const card = page.getByRole('region', { name: 'Questions on the form' });
  await expect(card.getByRole('button', { name: 'Save form' })).toBeDisabled();
  await card.getByRole('group', { name: 'City' }).getByRole('button', { name: 'Required' }).click();
  await card.getByRole('group', { name: 'Leaving date' }).getByRole('button', { name: 'Hide' }).click();
  await card.getByRole('group', { name: 'Notes' }).getByRole('button', { name: 'Hide' }).click();
  await card.getByText('Age group').click();
  await card.getByText('Family members').click();
  await card.getByRole('button', { name: 'Add a question' }).click();
  await card.getByLabel('Question', { exact: true }).fill('How will you come?');
  await card.getByLabel('Answers to choose from (optional)').fill('Car, Bus, Train');
  await card.getByRole('group', { name: 'Your own questions' }).getByText('Required').click();
  await card.getByRole('button', { name: 'Add a question' }).click();
  await card.getByLabel('Question', { exact: true }).last().fill('Train number');
  await card.getByLabel('Note at the top of the form (optional)').fill('Jay Swaminarayan!\nPlease bring your ID.');
  await page.screenshot({ path: `screens/${info.project.name}/request-form-settings.jpg`, fullPage: true, type: 'jpeg', quality: 60, scale: 'css' });
  await card.getByRole('button', { name: 'Save form' }).click();
  await expect(page.getByText('The form is saved')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Save form' })).toBeDisabled();

  await page.goto(link);
  await expect(page.getByText('Please bring your ID.')).toBeVisible();
  for (const gone of ['Leaves on', 'Age group', /^Anything we should know/]) await expect(page.getByLabel(gone)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add a family member' })).toHaveCount(0);
  await page.screenshot({ path: `screens/${info.project.name}/request-form-short.jpg`, fullPage: true, type: 'jpeg', quality: 60, scale: 'css' });
  await page.getByLabel('Your name').fill('Short Form');
  await choose(page, 'Gender', 'Male');
  await page.getByLabel('Phone', { exact: true }).fill('99999 55555');
  await page.getByRole('button', { name: 'Open the calendar for Arrives on' }).click();
  await page.getByRole('button', { name: 'Today' }).click();
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByLabel('City', { exact: true })).toBeFocused(); // it has to be filled in
  await page.getByLabel('City', { exact: true }).fill('Surat');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Please answer this question: How will you come?')).toBeVisible();
  await choose(page, 'How will you come?', 'Train');
  await page.getByLabel('Train number (optional)').fill('12901');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Your request is sent')).toBeVisible();
  await open(page, '/requests', 'Requests');
  await expect(page.getByRole('region', { name: 'Requests' })).toContainText('Short Form');
  await page.getByRole('button', { name: 'See Short Form’s request' }).click();
  const asked = dialog(page);
  await expect(asked).toContainText('How will you come? Train');
  await expect(asked).toContainText('Train number 12901');
  await page.screenshot({ path: `screens/${info.project.name}/request-answers.jpg`, fullPage: true, type: 'jpeg', quality: 60, scale: 'css' });
});

async function changeEvent(page: Page, name: string) {
  await page.getByRole('button', { name: /Change event$/ }).click();
  await page.getByRole('menuitemradio', { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page.getByRole('button', { name: new RegExp(`^${name}.*Change event$`) })).toBeVisible();
}

test('lists every request in one table, by city, and keeps the form light', async ({ page }, info) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/requests?tab=form', 'Requests');
  await page.getByText('Let guests ask for a room online').click();
  const link = (await page.getByRole('link', { name: 'See the page' }).getAttribute('href'))!;
  await page.evaluate(() => localStorage.setItem('utara-theme', 'dark'));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('about:blank');
  await page.goto(link);
  await expect(page.getByLabel('Your name')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark');
  // The form has the whole width
  if (info.project.name !== 'phone') expect((await page.locator('form').boundingBox())!.width).toBeGreaterThan(page.viewportSize()!.width * 0.85);
  await page.screenshot({ path: `screens/${info.project.name}/form-light.jpg`, fullPage: true, type: 'jpeg', quality: 60, scale: 'css' });

  for (const [name, city, phone, family] of [['Kiran Rana', 'Surat', '90000 10001', true], ['Mina Rana', 'surat', '90000 10002', false], ['Jigar Soni', 'Navsari', '90000 10003', false]] as const) {
    await page.getByLabel('Your name').fill(name);
    await choose(page, 'Gender', 'Male');
    await page.getByLabel('Phone', { exact: true }).fill(phone);
    await page.getByLabel('City', { exact: true }).fill(city);
    await page.getByLabel('Arrives on', { exact: true }).fill(showDate(today()));
    if (family) {
      await page.getByRole('button', { name: 'Add a family member' }).click();
      await page.getByLabel('Name of guest 2').fill('Hetal Rana');
      await choose(page, 'Relation to you', 'Wife');
      await page.getByRole('checkbox', { name: /^Same dates/ }).uncheck();
      await page.getByRole('group', { name: 'Family member 2' }).getByLabel('Leaves on', { exact: true }).fill(showDate(addDays(today(), 2)));
      await page.getByRole('group', { name: 'Family member 2' }).getByLabel('Leaves on', { exact: true }).press('Tab');
      await page.screenshot({ path: `screens/${info.project.name}/form-family.jpg`, fullPage: true, type: 'jpeg', quality: 60, scale: 'css' });
    }
    await page.getByRole('button', { name: 'Send request' }).click();
    await page.getByRole('button', { name: 'Send another request' }).click();
  }

  // Dark again everywhere else
  await page.goto('about:blank');
  await open(page, '/requests', 'Requests');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByText('3 requests, 4 people')).toBeVisible();
  await page.screenshot({ path: `screens/${info.project.name}/requests-table.jpg`, fullPage: true, type: 'jpeg', quality: 60, scale: 'css' });
  const cities = page.getByRole('combobox').filter({ hasText: 'All cities' });
  await cities.click();
  await page.getByRole('option', { name: /^surat \(2\)$/i }).click();
  await expect(page.getByText('2 requests, 3 people')).toBeVisible();
  await expect(page.getByRole('button', { name: 'See Jigar Soni’s request' })).toHaveCount(0);
  await expect(page.getByRole('row', { name: /Kiran Rana/ })).toContainText('1 man, 1 woman');
  // The file holds what the filters leave, as Excel and as PDF
  const get = async (kind: 'Excel' | 'PDF') => {
    await page.getByRole('button', { name: 'Export' }).click();
    await expect(dialog(page)).toContainText('Only what the filters show: City: Surat');
    const saved = page.waitForEvent('download');
    await dialog(page).getByRole('button', { name: kind }).click();
    const file = await saved;
    await expect(page.getByText('The file is in your downloads').last()).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    return file;
  };
  await page.getByRole('button', { name: 'Export' }).click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `screens/${info.project.name}/export-dialog.jpg`, type: 'jpeg', quality: 60, scale: 'css' });
  await page.keyboard.press('Escape');
  const [asked, totals] = await readExcel(await (await get('Excel')).path());
  expect(asked.data.slice(1).map(x => x[0])).toEqual(['Mina Rana', 'Kiran Rana', 'Hetal Rana']);
  expect(totals.data.slice(1).map(x => x.slice(0, 2))).toEqual([['People', 3], ['Requests', 2], ['Men', 2], ['Women', 1], ['Children', 0], ['Filters', 'City: Surat']]);
  const pdf = await get('PDF');
  expect(pdf.suggestedFilename()).toMatch(/^Test event Requests, \d{4}-\d\d-\d\d\.pdf$/);
  expect(readFileSync(await pdf.path()).subarray(0, 5).toString()).toBe('%PDF-');
  await pdf.saveAs(`screens/${info.project.name}/requests.pdfbin`);
  await page.getByRole('button', { name: 'See Kiran Rana’s request' }).click();
  await expect(dialog(page)).toContainText('Hetal Rana (Wife)');
  await page.keyboard.press('Escape');

  // The family opens under its request; dates leave out who isn't there then, and the counts follow
  await page.getByRole('button', { name: 'Clear filters' }).click();
  const shot = (name: string) => page.screenshot({ path: `screens/${info.project.name}/${name}.jpg`, fullPage: true, type: 'jpeg', quality: 60, scale: 'css' });
  const family = page.getByRole('table', { name: 'Family of Kiran Rana' });
  await expect(family).toHaveCount(0);
  const arrow = page.getByRole('button', { name: 'Family of Kiran Rana' });
  await expect(arrow).toHaveAttribute('aria-expanded', 'false');
  await arrow.click();
  await expect(family).toContainText('Hetal Rana');
  await expect(family).toContainText('Wife');
  await expect(family).toContainText('Main guest');
  await expect(page.getByRole('button', { name: 'Family of Jigar Soni' })).toHaveCount(0); // came alone
  await shot('requests-family');
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(v => `${v.id}: ${v.nodes[0].target.join(' ')}`)).toEqual([]);
  const till = async (label: string, n: number) => { await page.getByLabel(label, { exact: true }).fill(showDate(addDays(today(), n))); await page.getByLabel(label, { exact: true }).press('Tab'); };
  // By arrival at first: everyone came today, so a later From leaves nobody, whether they have a leaving date or not
  const all = page.getByText('3 requests, 4 people');
  await till('From date', 1);
  await expect(page.getByText('No request matches')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(all).toBeVisible();
  // From the calendar, with the mouse
  for (const label of ['From date', 'To date']) {
    await page.getByRole('button', { name: `Open the calendar for ${label}` }).click();
    await page.getByRole('dialog', { name: `Calendar for ${label}` }).getByRole('button', { name: 'Today', exact: true }).click();
    await expect(page.getByLabel(label, { exact: true })).toHaveValue(showDate(today()));
  }
  await expect(all).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  // Typed with its slashes, as the desk writes it, and in digits only
  for (const typed of [showDate(addDays(today(), 1)), showDate(addDays(today(), 1)).replaceAll('/', '')]) {
    await page.getByLabel('From date', { exact: true }).pressSequentially(typed);
    await expect(page.getByLabel('From date', { exact: true })).toHaveValue(showDate(addDays(today(), 1)));
    await expect(page.getByText('No request matches')).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
  }
  // A short date and Enter
  await page.getByLabel('From date', { exact: true }).pressSequentially(showDate(addDays(today(), 1)).replace(/\d\d(\d\d)$/, '$1'));
  await page.getByLabel('From date', { exact: true }).press('Enter');
  await expect(page.getByText('No request matches')).toBeVisible();
  // Leaving: only Hetal has a day
  await choose(page, 'Dates are for', 'Leaving');
  await expect(page.getByText('1 request, 1 person')).toBeVisible();
  // Staying: Hetal left on the second day
  await choose(page, 'Dates are for', 'Staying');
  await expect(all).toBeVisible();
  await till('From date', 3);
  await expect(page.getByText('3 requests, 3 people')).toBeVisible();
  await expect(family).not.toContainText('Hetal Rana');
  await expect(page.getByRole('row', { name: /^Family of Kiran Rana/ }).first()).toContainText('1 of 2');
  await shot('requests-dates');
  await choose(page, 'Dates are for', 'Asked on');
  await expect(page.getByText('No request matches')).toBeVisible();
  await choose(page, 'Dates are for', 'Arriving');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await till('To date', -1);
  await expect(page.getByText('No request matches')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Which requests' })).toContainText('All0');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await arrow.click();
  await expect(family).toHaveCount(0);
  await page.getByRole('button', { name: 'See Kiran Rana’s request' }).click();
  await dialog(page).getByRole('button', { name: 'Refuse Kiran Rana’s request' }).click();
  await dialog(page).getByRole('button', { name: 'Refuse', exact: true }).click();
  await expect(dialog(page).getByRole('link', { name: 'Tell them' })).toBeVisible();

  // A long list goes on more pages
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(k => k.startsWith('utara-test-data'))!;
    const store = JSON.parse(localStorage.getItem(key)!);
    const event = store.events.find((e: { requests: unknown[] }) => e.requests.length);
    const family = event.requests.find((r: { people: unknown[] }) => r.people.length > 1);
    for (let i = 0; i < 40; i++) event.requests.push({ ...family, id: `more-${i}`, notes: '' });
    localStorage.setItem(key, JSON.stringify(store));
  });
  await page.reload();
  await expect(page.getByText('43 requests, 84 people')).toBeVisible();
  await page.getByRole('button', { name: 'Export' }).click();
  await expect(dialog(page)).toContainText('Every request, as no filter is on');
  const long = page.waitForEvent('download');
  await dialog(page).getByRole('button', { name: 'PDF' }).click();
  const file = await long;
  const pages = Number(/\/Count (\d+)/.exec(readFileSync(await file.path()).toString('latin1'))![1]);
  expect(pages).toBe(4);
  await file.saveAs(`screens/${info.project.name}/requests-long.pdfbin`);
});

test('goes on when a translator has changed the page', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await expect(page.locator('html')).toHaveAttribute('translate', 'no');
  await open(page, '/requests?tab=form', 'Requests');
  await page.getByText('Let guests ask for a room online').click();
  const link = (await page.getByRole('link', { name: 'See the page' }).getAttribute('href'))!;
  await page.goto(link);
  for (const name of ['Asha Mehta', 'Bina Mehta']) {
    await page.getByLabel('Your name').fill(name);
    await choose(page, 'Gender', 'Female');
    await page.getByLabel('Phone', { exact: true }).fill(name.startsWith('A') ? '90000 20001' : '90000 20002');
    await page.getByLabel('Arrives on', { exact: true }).fill(showDate(today()));
    await page.getByRole('button', { name: 'Send request' }).click();
    await page.getByRole('button', { name: 'Send another request' }).click();
  }
  await open(page, '/requests', 'Requests');
  // As Chrome's translator does: each text goes into elements of its own
  const translate = () => page.evaluate(() => {
    const walk = document.createTreeWalker(document.getElementById('root')!, NodeFilter.SHOW_TEXT);
    const all: Text[] = [];
    while (walk.nextNode()) if (walk.currentNode.nodeValue?.trim() && walk.currentNode.parentElement?.tagName !== 'FONT') all.push(walk.currentNode as Text);
    for (const text of all) {
      const outer = document.createElement('font');
      const inner = document.createElement('font');
      inner.textContent = text.nodeValue;
      outer.append(inner);
      text.replaceWith(outer);
    }
  });
  await translate();
  await page.getByRole('searchbox', { name: 'Name, phone or city' }).fill('Asha');
  await expect(page.getByRole('row', { name: /Bina Mehta/ })).toHaveCount(0);
  for (const kind of ['Excel', 'PDF']) {
    await translate();
    await page.getByRole('button', { name: 'Export' }).click();
    await translate();
    const saved = page.waitForEvent('download');
    await dialog(page).getByRole('button', { name: kind }).click();
    await saved;
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await translate();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('row', { name: /Bina Mehta/ })).toHaveCount(1);
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
});

test('gives men and women of a family their own rooms and dates', async ({ page }) => {
  const day = (n: number) => new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10).split('-').reverse().join('/');
  await signInAs(page, 'Test Owner');
  await open(page, '/rooms', 'Rooms');
  for (const [number, who, chip] of [['Pair-M', 'Only men', 'Men'], ['Pair-W', 'Only women', 'Women']] as const) {
    await page.getByRole('button', { name: 'Add room' }).click();
    await dialog(page).getByLabel('Room number').fill(number);
    await dialog(page).getByRole('button', { name: who }).click();
    await dialog(page).getByRole('button', { name: 'Save room' }).click();
    await expect(page.getByRole('row', { name: new RegExp(number) })).toContainText(chip);
  }

  // A guest asks: everyone has their own days, and there is no room to choose
  await open(page, '/requests?tab=form', 'Requests');
  await page.getByText('Let guests ask for a room online').click();
  const link = (await page.getByRole('link', { name: 'See the page' }).getAttribute('href'))!;
  await page.goto(link);
  await page.getByLabel('Your name').fill('Hari Joshi');
  await page.getByLabel('Phone', { exact: true }).fill('99999 77777');
  await page.getByLabel('Arrives on', { exact: true }).fill(day(0));
  await page.getByLabel('Leaves on', { exact: true }).fill(day(2));
  for (const [n, name, gender] of [[2, 'Hema Joshi', 'Female'], [3, 'Harsh Joshi', 'Male']] as const) {
    await page.getByRole('button', { name: 'Add a family member' }).click();
    const card = page.getByRole('group', { name: `Family member ${n}` });
    await card.getByLabel(`Name of guest ${n}`).fill(name);
    await choose(card, 'Relation to you', n === 2 ? 'Wife' : 'Son');
    await choose(card, 'Gender', gender);
  }
  await choose(page.getByRole('group', { name: 'Family member 3' }), 'Age group', 'Child');
  await expect(page.getByLabel('Arrives on', { exact: true })).toHaveCount(1);
  await page.getByRole('checkbox', { name: /^Same dates for everyone/ }).uncheck();
  await page.getByRole('checkbox', { name: /^Same phone number/ }).uncheck();
  const hema = page.getByRole('group', { name: 'Family member 2' });
  await expect(hema.getByLabel('Leaves on', { exact: true })).toHaveValue(day(2));
  await hema.getByLabel('Phone').fill('88888 6666');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(hema.getByLabel('Phone')).toBeFocused(); // one digit is missing
  await hema.getByLabel('Phone').fill('88888 66666');
  await hema.getByLabel('Arrives on', { exact: true }).fill(day(1));
  await hema.getByLabel('Leaves on', { exact: true }).fill(day(3));
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Please choose a gender for everyone')).toBeVisible();
  await page.getByRole('combobox', { name: 'Gender', exact: true }).first().click();
  await page.getByRole('option', { name: 'Male', exact: true }).click();
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Your request is sent')).toBeVisible();

  // The desk approves it with a room for each side, and the boy stays with his mother
  await open(page, '/requests', 'Requests');
  await page.getByRole('button', { name: 'See Hari Joshi’s request' }).click();
  await expect(dialog(page).getByText(/Hema Joshi \(Wife\), female, .*, 8888866666/)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Approve Hari Joshi’s request' }).click();
  await expect(dialog(page).getByRole('switch', { name: 'Separate rooms for men and women' })).toBeChecked();
  const men = dialog(page).getByRole('combobox', { name: 'Room for men' });
  await men.fill('pair');
  await expect(dialog(page).getByRole('option')).toHaveCount(1);
  await dialog(page).getByRole('option', { name: /^Pair-M/ }).click();
  await dialog(page).getByRole('combobox', { name: 'Room for women' }).fill('pair');
  await dialog(page).getByRole('option', { name: /^Pair-W/ }).click();
  await dialog(page).getByRole('group', { name: 'Harsh Joshi stays with' }).getByRole('button', { name: 'Women' }).click();
  await dialog(page).getByRole('button', { name: 'Reserve 3 beds' }).click();
  await expect(page.getByText('Hari Joshi and family have beds in Pair-M, Pair-W')).toBeVisible();

  // Only those who are due today are ticked to come in
  await open(page, '/bookings?tab=reservations', 'Bookings');
  await page.getByRole('searchbox', { name: 'Name, room, city or phone' }).fill('Joshi');
  await page.getByRole('button', { name: 'Check in Hari Joshi' }).click();
  await expect(dialog(page).getByRole('checkbox', { name: /^Harsh Joshi/ })).toBeChecked();
  await expect(dialog(page).getByRole('checkbox', { name: /^Hema Joshi/ })).not.toBeChecked();
  await dialog(page).getByRole('button', { name: /^Check in/ }).click();
  await expect(page.getByRole('button', { name: 'Check in Hari Joshi' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Check in Hema Joshi' })).toBeVisible();
  await open(page, '/occupancy', 'Occupancy');
  await page.getByRole('button', { name: /^Pair-W/ }).click();
  await expect(dialog(page)).toContainText('only for women');
  await expect(dialog(page)).toContainText('Harsh Joshi');
  await expect(dialog(page)).toContainText('Hema Joshi');
  await page.keyboard.press('Escape');

  // At the desk, a women's room makes the guest a woman, and a man can't be put there
  await open(page, '/bookings', 'Bookings');
  await pickRoom(page, 'pairw', 'Pair-W');
  await expect(page.getByRole('combobox', { name: 'Gender', exact: true })).toHaveText('Female');
  await page.getByRole('button', { name: 'Add a family member' }).click();
  await expect(page.getByRole('combobox', { name: 'Room for women' })).toHaveValue(/Pair-W/);
  await expect(page.getByRole('combobox', { name: 'Room for men' })).toHaveValue('');

  // The room can't become a men's room around them
  await open(page, '/rooms', 'Rooms');
  await page.getByRole('row', { name: /Pair-W/ }).getByRole('button', { name: /^Edit/ }).click();
  await dialog(page).getByRole('button', { name: 'Only men' }).click();
  await dialog(page).getByRole('button', { name: 'Save room' }).click();
  await expect(dialog(page)).toContainText('Room Pair-W can’t be only for men yet. Move Hema Joshi first.');
});

test('makes an event, keeps its data apart, and deletes it', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/events', 'Events');
  await page.getByRole('button', { name: 'Add event' }).click();
  await dialog(page).getByLabel('Event name').fill('Patotsav 2027');
  await dialog(page).getByLabel('Place').fill('Rajkot');
  await dialog(page).getByLabel('First day', { exact: true }).fill('10/02/2027');
  // The last day from the calendar, which opens on the first day it may be
  await dialog(page).getByRole('button', { name: 'Open the calendar for Last day' }).click();
  await expect(page.getByRole('button', { name: '9 February 2027', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '14 February 2027', exact: true }).click();
  await expect(dialog(page).getByLabel('Last day', { exact: true })).toHaveValue('14/02/2027');
  await dialog(page).getByRole('button', { name: 'Add event' }).click();

  // It opens by itself, empty, at its rooms
  await expect(page.getByRole('heading', { level: 1, name: 'Rooms' })).toBeVisible();
  await expect(page.getByText('No rooms yet')).toBeVisible();
  await page.getByRole('button', { name: 'Add room' }).click();
  await dialog(page).getByLabel('Room number').fill('A-101');
  await dialog(page).getByRole('button', { name: 'Save room' }).click();
  await expect(page.getByText('1 room, 4 beds')).toBeVisible();
  for (const [path, heading, empty] of [['/guests', 'Guests', 'No bookings yet'], ['/staff', 'Staff', 'No staff yet'],
    ['/services', 'Services', 'Nothing needs fixing'], ['/room-details', 'Room details', 'No one is staying right now'], ['/reports', 'Reports', 'No one came or left in these dates'],
    ['/bookings', 'Bookings', 'No one is checked in']] as const) {
    await open(page, path, heading);
    await expect(page.getByText(empty)).toBeVisible();
  }

  // The page that is open changes with the event, and the choice survives a reload
  await open(page, '/rooms', 'Rooms');
  await changeEvent(page, 'Test event');
  await expect(page.getByText('28 rooms, 136 beds')).toBeVisible();
  await page.reload();
  await expect(page.getByText('28 rooms, 136 beds')).toBeVisible();
  await changeEvent(page, 'Patotsav 2027');
  await expect(page.getByText('1 room, 4 beds')).toBeVisible();

  await open(page, '/events', 'Events');
  await page.getByRole('button', { name: 'Delete Patotsav 2027' }).click();
  await expect(dialog(page).getByRole('button', { name: 'Delete event' })).toBeDisabled();
  await dialog(page).getByRole('textbox').fill('Patotsav 2027');
  await dialog(page).getByRole('button', { name: 'Delete event' }).click();
  await expect(page.getByText('Patotsav 2027 is deleted')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Patotsav 2027' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Test event.*Change event$/ })).toBeVisible();
});

test('gives someone a role in one event only', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await changeEvent(page, 'Youth shibir');
  await open(page, '/users', 'Users');
  await page.getByRole('button', { name: /^Add to this event.*Test Viewer/ }).click();
  await expect(dialog(page).getByRole('checkbox', { name: 'Test event' })).toBeChecked();
  const rights = dialog(page).getByRole('group', { name: 'Rights in Youth shibir' });
  await choose(rights, 'Role', 'Editor');
  await rights.getByRole('button', { name: 'Rooms', exact: true }).click();
  await rights.getByRole('button', { name: 'Events', exact: true }).click();
  // In the other event they can look at the staff
  await dialog(page).getByRole('group', { name: 'Rights in Test event' }).getByRole('button', { name: 'Staff', exact: true }).click();
  await page.screenshot({ path: `screens/${test.info().project.name}/user-pages.jpg`, type: 'jpeg', scale: 'css' });
  await dialog(page).getByRole('button', { name: 'Save user' }).click();
  await expect(page.getByText('Test Viewer is updated')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit Test Viewer' })).toBeVisible();

  // The same person: no rooms page in one event, rooms to edit in the other
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitem', { name: 'Switch test user' }).click();
  await page.getByRole('button', { name: 'Test Viewer' }).click();
  // This device keeps the event that was open last
  await expect(page.getByRole('button', { name: /^Youth shibir.*Change event$/ })).toBeVisible();
  await open(page, '/rooms', 'Rooms');
  await expect(page.getByRole('button', { name: 'Add room' })).toBeVisible();
  // The Events page shows only their events, with nothing to change
  await open(page, '/events', 'Events');
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['Test event', 'Youth shibir']);
  await expect(page.getByRole('button', { name: /^(Add|Edit|Delete)/ })).toHaveCount(0);
  await open(page, '/rooms', 'Rooms');
  // Changing to an event where the open page isn't theirs leaves that page
  await changeEvent(page, 'Test event');
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await page.goto('./#/rooms');
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await open(page, '/staff', 'Staff');
  await expect(page.getByText('Ketan Bhatt')).toBeVisible();
  await expect(page.getByRole('main').getByRole('button', { name: /^(Add person|Edit|Remove)/ })).toHaveCount(0);
  await changeEvent(page, 'Youth shibir');
  await expect(page.getByRole('link', { name: 'Staff' })).toHaveCount(0);
});

test('adds a user to several events at once', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/users', 'Users');
  await page.getByRole('button', { name: 'Add user' }).click();
  await dialog(page).getByLabel('Name', { exact: true }).fill('Two Events');
  await dialog(page).getByLabel('Email').fill('two@example.org');
  await dialog(page).getByLabel('First password').fill('long enough');
  await dialog(page).getByRole('checkbox', { name: 'Test event' }).uncheck();
  await dialog(page).getByRole('button', { name: 'Save user' }).click();
  await expect(dialog(page).getByRole('alert')).toHaveText('Choose at least one event');
  await dialog(page).getByRole('checkbox', { name: 'Test event' }).check();
  await dialog(page).getByRole('checkbox', { name: 'Youth shibir' }).check();
  await choose(dialog(page).getByRole('group', { name: 'Rights in Youth shibir' }), 'Role', 'Editor');
  await dialog(page).getByRole('button', { name: 'Save user' }).click();
  await expect(page.getByText('Two Events is added')).toBeVisible();
  await expect(page.getByText('Also in Youth shibir').first()).toBeVisible();
});

test('shows no other events to someone who has one', async ({ page }) => {
  await signInAs(page, 'Test Front Desk');
  await expect(page.getByText('Test event', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Change event/ })).toHaveCount(0);
  await page.goto('./#/events');
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
});

test('works from the keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'phones have no keyboard');
  await signInAs(page, 'Test Owner');
  await open(page, '/bookings', 'Bookings');
  const room = page.getByRole('combobox', { name: 'Room', exact: true });
  await room.focus();
  await page.keyboard.type('mukta');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(room).toHaveValue('M-102, Mukta Bhavan');
  await open(page, '/occupancy', 'Occupancy');
  await page.getByRole('button', { name: /^A-102/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Room A-102' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // A dropdown: open, type its first letters, take it
  await open(page, '/rooms', 'Rooms');
  const building = page.getByRole('combobox', { name: 'All buildings' });
  await building.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.type('muk');
  await page.keyboard.press('Enter');
  await expect(building).toHaveText('Mukta Bhavan');

  // A date, typed without its slashes; Escape closes the calendar but not the dialog
  await open(page, '/events', 'Events');
  await page.getByRole('button', { name: 'Add event' }).click();
  const day = dialog(page).getByLabel('First day', { exact: true });
  await day.focus();
  await page.keyboard.type('05032027');
  await expect(day).toHaveValue('05/03/2027');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: '5 March 2027', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(day).toHaveValue('06/03/2027');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Add an event' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // The event menu
  await page.getByRole('button', { name: /Change event$/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitemradio', { checked: true })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /^Youth shibir.*Change event$/ })).toBeFocused();
});
