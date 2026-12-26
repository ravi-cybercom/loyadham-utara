// The menu stands still while the page scrolls, also on a Windows screen set to 125%.
import { expect, test } from '@playwright/test';
import { open, signInAs } from './helpers';

test.use({ viewport: { width: 1536, height: 560 }, deviceScaleFactor: 1.25 });
test.skip(({ isMobile }) => isMobile, 'a phone has no side menu');

test('the menu and its icons do not move or blur while scrolling', async ({ page }) => {
  await signInAs(page, 'Test Owner');
  await open(page, '/bookings', 'Bookings');
  const box = (await page.locator('aside').boundingBox())!;
  const clip = { x: 0, y: 0, width: box.width, height: 560 };
  const shot = async () => (await page.screenshot({ clip, scale: 'device', animations: 'disabled' })).toString('base64');
  await page.mouse.move(900, 400);
  const still = await shot();
  let differs = 0;
  for (const by of [33, 7, 120, 61, 249, 13, -77, 401, -5, -300]) {
    await page.mouse.wheel(0, by);
    await page.waitForTimeout(120);
    if (await shot() !== still) differs++;
  }
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);

  // Scrolled by itself, each icon keeps its shape and its place beside its word
  await page.mouse.move(120, 300);
  const seen: Record<string, string[]> = {};
  for (const by of [0, 1, 1, 1, 2, 3, 5, 7, 11, 13, 17, -9, -3, -1]) {
    await page.mouse.wheel(0, by);
    await page.waitForTimeout(80);
    const png = await shot();
    const rows = await page.evaluate(async data => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), x => x.charCodeAt(0))]));
      const canvas = Object.assign(document.createElement('canvas'), { width: bitmap.width, height: bitmap.height });
      const c = canvas.getContext('2d')!;
      c.drawImage(bitmap, 0, 0);
      const area = document.querySelector('aside nav')!.getBoundingClientRect();
      return [...document.querySelectorAll('aside nav a')].flatMap(a => {
        const icon = a.querySelector('svg')!.getBoundingClientRect();
        if (icon.top < area.top + 8 || icon.bottom > area.bottom - 8 || a.className.includes('bg-accent-soft') || a.matches(':hover')) return [];
        const dpr = devicePixelRatio;
        const ink = (left: number, right: number) => {
          const [x, y, w, h] = [Math.floor(left * dpr), Math.floor((icon.top - 5) * dpr), Math.ceil((right - left) * dpr), Math.ceil((icon.height + 10) * dpr)];
          const d = c.getImageData(x, y, w, h).data;
          const lines = Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, i) => 255 - d[(r * w + i) * 4]).reduce((m, v) => m + v, 0));
          const on = lines.map((v, i) => (v > 150 ? i : -1)).filter(i => i >= 0);
          return { top: y + on[0], tall: on[on.length - 1] - on[0] + 1 };
        };
        const [i, t] = [ink(icon.left - 1, icon.right + 1), ink(icon.right + 6, icon.right + 40)];
        return [[a.textContent!, `${i.top - t.top}/${i.tall}/${t.tall}`]];
      });
    }, png);
    for (const [name, shape] of rows) (seen[name] ??= []).push(shape);
  }
  const moved = Object.entries(seen).filter(([, s]) => new Set(s).size > 1).map(([n, s]) => `${n}: ${[...new Set(s)].join(' ')}`);
  expect({ differs, moved }).toEqual({ differs: 0, moved: [] });
});
