// Long lists scroll by wheel, finger and scrollbar, stay where they were left, and stay open.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { open, signInAs, watch } from './helpers';

// With real scrollbars, as on Windows
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const panel = (page: Page) => page.locator('.drop');
const top = (page: Page) => panel(page).evaluate(el => Math.round(el.scrollTop));

/** Scrolls the open list to its end the way the device does it, and checks that it stays there. */
async function toTheEnd(page: Page, phone: boolean, last: Locator) {
  const list = panel(page);
  await expect(list).toBeVisible();
  await page.waitForTimeout(200);
  const far = await list.evaluate(el => el.scrollHeight - el.clientHeight);
  expect(far, 'the list is long enough to scroll').toBeGreaterThan(10);
  const box = (await list.boundingBox())!;
  const x = box.x + box.width / 2;
  if (phone) {
    // A finger, swiping up inside the list until its end
    const cdp = await page.context().newCDPSession(page);
    const from = box.y + box.height * 0.85;
    const to = box.y + box.height * 0.15;
    for (let i = 0; i < 12 && await top(page) < far - 2; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: from }] });
      for (let step = 1; step <= 10; step++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: from + ((to - from) * step) / 10 }] });
        await page.waitForTimeout(16);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(150);
      if (!i) expect(await top(page), 'one swipe moves it').toBeGreaterThan(Math.min(far, 60) - 2);
    }
  } else {
    await page.mouse.move(x, box.y + box.height * 0.7);
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, far / 5); await page.waitForTimeout(60); }
  }
  await page.waitForTimeout(400);
  expect(await top(page), 'it stays at the end').toBeGreaterThanOrEqual(far - 2);
  await expect(last).toBeInViewport({ ratio: 0.9 });
}

test('every list scrolls to its last choice, which can be picked', async ({ page }, info) => {
  const phone = info.project.name === 'phone';
  const problems = watch(page);
  const size = page.viewportSize()!;
  const height = (h: number) => page.setViewportSize({ width: size.width, height: h });
  await signInAs(page, 'Test Owner');

  await open(page, '/bookings', 'Bookings');
  const room = page.getByRole('combobox', { name: 'Room', exact: true });
  await room.click();
  await toTheEnd(page, phone, page.getByRole('option').last());
  const name = (await page.getByRole('option').last().locator('span').first().textContent())!;
  await page.getByRole('option').last().click();
  await expect(room).toHaveValue(new RegExp(`^${name},`));

  // The same list inside a window
  await open(page, '/services', 'Services');
  await page.getByRole('button', { name: 'New ticket' }).click();
  await page.getByRole('dialog').getByRole('combobox', { name: 'Room', exact: true }).click();
  await toTheEnd(page, phone, page.getByRole('option').last());
  await page.getByRole('option').last().click();
  await expect(panel(page)).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Short lists have to scroll too when the screen is low
  await height(380);
  await open(page, '/staff', 'Staff');
  const department = page.getByRole('combobox', { name: 'All departments' });
  await department.click();
  await toTheEnd(page, phone, page.getByRole('option', { name: 'Engineering' }));
  await page.getByRole('option', { name: 'Engineering' }).click();
  await expect(department).toHaveText('Engineering');
  // The arrow keys bring their choice into view
  await department.press('ArrowDown');
  await department.press('Home');
  await expect(page.getByRole('option').first()).toBeInViewport({ ratio: 0.9 });
  await department.press('End');
  await expect(page.getByRole('option').last()).toBeInViewport({ ratio: 0.9 });
  await page.keyboard.press('Escape');

  await height(250);
  await page.getByRole('button', { name: /Change event$/ }).click();
  await toTheEnd(page, phone, page.getByRole('menuitem').last());
  await page.keyboard.press('Escape');
  await height(300);
  await open(page, '/reports', 'Reports');
  await page.getByRole('button', { name: 'Open the calendar for From' }).click();
  await toTheEnd(page, phone, panel(page).getByRole('button', { name: 'Today' }));
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('the scrollbar of a list can be dragged', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'a phone has no scrollbar to drag');
  await signInAs(page, 'Test Owner');
  await open(page, '/bookings', 'Bookings');
  await page.getByRole('combobox', { name: 'Room', exact: true }).click();
  await page.waitForTimeout(200);
  expect(await panel(page).evaluate((el: HTMLElement) => el.offsetWidth - el.clientWidth)).toBeGreaterThan(8);
  const box = (await panel(page).boundingBox())!;
  await page.mouse.move(box.x + box.width - 8, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 8, box.y + 160, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  await expect(panel(page)).toBeVisible();
  expect(await top(page)).toBeGreaterThan(100);
});
