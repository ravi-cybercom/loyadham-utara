import { expect, test, type Page } from '@playwright/test';
import { open, signInAs, watch } from './helpers';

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
  await expect(page.getByText(/is checked in to G-102, booking \d{5}/)).toBeVisible();
  // Room and city stay for the next person; the name is empty again
  await expect(page.getByLabel('Guest’s name')).toHaveValue('');
  await expect(page.getByLabel('City', { exact: true })).toHaveValue('Surat');

  await open(page, '/occupancy', 'Occupancy');
  await expect(page.getByRole('button', { name: /^G-102 Overbooked/ })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Find a room or guest' }).fill('ટેસ્ટ');
  await page.getByRole('button', { name: /^G-102/ }).click();
  await dialog(page).getByRole('button', { name: 'Check out રમેશભાઈ ટેસ્ટ' }).click();
  await expect(dialog(page)).toContainText('1 pillow');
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

  await open(page, '/history', 'History');
  await page.getByLabel('Name', { exact: true }).fill('Cancelling');
  await expect(page.getByText('1 booking found')).toBeVisible();
  await expect(page.locator('tbody')).toContainText('Cancelled');
});

test('edits and deletes a past booking', async ({ page }) => {
  await signInAs(page, 'Test Editor');
  await open(page, '/history', 'History');
  await page.getByRole('combobox', { name: 'Any status' }).selectOption('Checked Out');
  await expect(page.getByText(/bookings found/)).toBeVisible();
  await expect(page.locator('tbody')).not.toContainText('Checked In');
  await page.getByRole('button', { name: /^Edit / }).first().click();
  await dialog(page).getByLabel('Guest’s name').fill('Renamed Guest');
  await dialog(page).getByLabel('City').fill('');
  await dialog(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('The booking is updated')).toBeVisible();
  await page.getByLabel('Name', { exact: true }).fill('Renamed');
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
  await dialog(page).getByLabel('Room', { exact: true }).selectOption('M-204');
  await dialog(page).getByLabel('What’s wrong?').fill('Door lock is stuck');
  await dialog(page).getByLabel('Priority').selectOption('High');
  await dialog(page).getByRole('button', { name: 'Save ticket' }).click();
  await expect(page.getByText('Door lock is stuck')).toBeVisible();
  await page.getByRole('button', { name: 'Edit the ticket for M-204' }).click();
  await dialog(page).getByLabel('Status').selectOption('Completed');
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
  await page.getByRole('button', { name: /^Activity/ }).click();
  await expect(page.getByText(/added staff: New Helper/)).toBeVisible();
  await page.getByRole('button', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('shows each user only their own pages', async ({ page }) => {
  await signInAs(page, 'Test Viewer');
  await expect(page.getByRole('button', { name: /^Check (in|out)/ })).toHaveCount(0);
  await page.goto('./#/users');
  await expect(page.getByRole('heading', { level: 1, name: /Jay Swaminarayan/ })).toBeVisible();
  const phone = await page.getByRole('button', { name: 'More' }).isVisible();
  if (phone) await page.getByRole('button', { name: 'More' }).click();
  const nav = phone ? dialog(page) : page.getByRole('complementary');
  await expect(nav.getByRole('link')).toHaveText(['Today', 'Occupancy', 'Reports', 'Settings']);
  await nav.getByRole('button', { name: 'Switch test user' }).click();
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
});
