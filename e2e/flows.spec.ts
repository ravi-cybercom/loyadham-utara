import { expect, test, type Page } from '@playwright/test';
import { choose, open, showFilters, signInAs, watch } from './helpers';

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
  await page.getByRole('searchbox', { name: 'Find by guest’s name' }).fill('Cancelling');
  await expect(page.getByText('1 booking found')).toBeVisible();
  await expect(page.locator('tbody')).toContainText('Cancelled');
});

test('edits and deletes a past booking', async ({ page }) => {
  await signInAs(page, 'Test Editor');
  await open(page, '/history', 'History');
  await showFilters(page);
  await choose(page, 'Status', 'Checked Out');
  await expect(page.getByText(/bookings found/)).toBeVisible();
  await expect(page.locator('tbody')).not.toContainText('Checked In');
  await page.getByRole('button', { name: /^Edit / }).first().click();
  await dialog(page).getByLabel('Guest’s name').fill('Renamed Guest');
  await dialog(page).getByLabel('City').fill('');
  await dialog(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('The booking is updated')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Find by guest’s name' }).fill('Renamed');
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
  await page.getByRole('button', { name: /^Activity/ }).click();
  await expect(page.getByText(/added staff: New Helper/)).toBeVisible();
  await page.getByRole('button', { name: 'Dark' }).click();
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
  await expect(payment.getByText('₹300 discount on ₹1,500')).toBeVisible();
  await page.getByLabel('Guest’s name').fill('Discount Guest');
  await page.getByRole('button', { name: 'Check in', exact: true }).last().click();
  await expect(page.getByText(/Discount Guest is checked in to Q-1, booking \d+, ₹1,200 paid/)).toBeVisible();
  // The next guest hasn't paid until someone says so
  await expect(payment.getByRole('switch')).not.toBeChecked();
  await page.getByLabel('Guest’s name').fill('Owing Guest');
  await page.getByRole('button', { name: 'Check in', exact: true }).last().click();
  await expect(page.getByText(/Owing Guest is checked in/)).toBeVisible();

  await open(page, '/occupancy', 'Occupancy');
  await expect(page.getByRole('button', { name: /^Q-1/ })).toContainText('1 not paid');
  await open(page, '/', 'Today');
  await page.getByRole('button', { name: 'Take payment from Owing Guest' }).click();
  await dialog(page).getByRole('button', { name: 'Mark as paid' }).click();
  await expect(page.getByText('Owing Guest paid ₹1,500')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Take payment from Owing Guest' })).toHaveCount(0);

  await open(page, '/history', 'History');
  await page.getByRole('searchbox', { name: 'Find by guest’s name' }).fill('Discount Guest');
  await expect(page.getByText('1 booking found')).toBeVisible();
  await expect(page.locator('tbody')).toContainText('Paid ₹1,200');
  await open(page, '/reports', 'Reports');
  const row = page.getByRole('region', { name: 'Payments by building' }).getByRole('row', { name: /^Other rooms/ });
  await expect(row).toContainText('₹2,700');
  await expect(row).toContainText('₹300');
});

async function changeEvent(page: Page, name: string) {
  await page.getByRole('button', { name: /Change event$/ }).click();
  await page.getByRole('menuitemradio', { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page.getByRole('button', { name: new RegExp(`^${name}.*Change event$`) })).toBeVisible();
}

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
  for (const [path, heading, empty] of [['/history', 'History', 'No bookings yet'], ['/guests', 'Guests', 'No guests yet'], ['/staff', 'Staff', 'No staff yet'],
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
  await dialog(page).getByRole('button', { name: 'Save user' }).click();
  await expect(page.getByText('Test Viewer is updated')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit Test Viewer' })).toBeVisible();

  // The same person: no rooms page in one event, rooms to edit in the other
  const more = page.getByRole('button', { name: 'More' });
  if (await more.isVisible()) await more.click();
  await page.getByRole('button', { name: 'Switch test user' }).click();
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
