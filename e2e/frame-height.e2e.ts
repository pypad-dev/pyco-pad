import { expect, test, type Page } from '@playwright/test';
import { LEAST_HEIGHT, desiredHeight } from '../src/frame-sizing';

// The pad in a frame on a page of its own (a stand-in for a Moodle question), on another origin, set up by the quiz script as a real page does. Both addresses are made up and
// answered by routes (the pad's from the dev server): Chromium will not let a page on one local address load scripts from another. What matters
// (docs/PROTOCOL.md, "Frame height"): the frame is as tall as the pad asks, stays still, follows the font size both ways, and is not moved by a pad that never loads.
const HOST = 'http://host.test';
const PAD = 'http://pad.test';
const hostPage = (rows: number, attributes = '') => `<!doctype html><meta charset="utf-8"><title>Question</title>
<body style="font:16px system-ui;max-width:760px;margin:1em auto">
<div class="que essay"><div class="content"><div class="formulation">
<p>Write a function.</p>
<div class="answer"><textarea name="q77:1_answer" id="q77:1_answer" rows="${rows}" style="width:100%"></textarea></div>
<script src="${PAD}/pycopad-mdl-quiz.js" data-create-pad data-strategy="default" ${attributes}></script>
</div></div></div></body>`;

async function open(page: Page, rows: number, padNeverLoads = false, attributes = '') {
  const blocked = { count: 0 };
  await page.route(`${PAD}/**`, async (route) => route.fulfill({ response: await route.fetch({ url: route.request().url().replace(PAD, 'http://localhost:5199'), headers: { ...route.request().headers(), host: 'localhost:5199' } }) }));
  // (a later route is tried first, so this one comes after the one that answers for the pad)
  if (padNeverLoads) await page.route(/pad\.test\/(\?.*)?$/, (route) => { blocked.count++; return route.abort(); });
  await page.route(`${HOST}/question`, (route) => route.fulfill({ contentType: 'text/html', body: hostPage(rows, attributes) }));
  await page.goto(`${HOST}/question`);
  const frame = page.locator('iframe[data-lms-widget]');
  await expect(frame).toBeVisible();
  const height = () => frame.evaluate((el) => Math.round(el.getBoundingClientRect().height));
  return { frame, height, blocked, inside: page.frameLocator('iframe[data-lms-widget]') };
}
const sample = async (page: Page, height: () => Promise<number>, ms = 3000) => {
  const seen = new Set<number>();
  const end = Date.now() + ms;
  while (Date.now() < end) { seen.add(await height()); await page.waitForTimeout(250); }
  return [...seen];
};

test('the frame is as tall as the pad asks, and stays still', async ({ page }) => {
  const { height, inside } = await open(page, 9);
  await expect(inside.locator('#btn-run')).toBeVisible();
  await expect.poll(height).toBe(desiredHeight(9, 11));
  expect(await sample(page, height)).toEqual([desiredHeight(9, 11)]);
});

test('a tall question (many rows) gets a tall frame, with no ceiling', async ({ page }) => {
  const { height, inside } = await open(page, 60);
  await expect(inside.locator('#btn-run')).toBeVisible();
  await expect.poll(height).toBe(desiredHeight(60, 11));
  expect(desiredHeight(60, 11)).toBeGreaterThan(1000);
});

test('a short question is never given less than the least height', async ({ page }) => {
  const { height, inside } = await open(page, 2);
  await expect(inside.locator('#btn-run')).toBeVisible();
  await expect.poll(height).toBe(LEAST_HEIGHT);
  expect(await sample(page, height, 1500)).toEqual([LEAST_HEIGHT]);
});

test('the frame follows the font size, taller and then shorter, and settles each time', async ({ page }) => {
  const { height, inside } = await open(page, 9);
  await expect.poll(height).toBe(desiredHeight(9, 11));
  await inside.locator('#btn-config').click();
  await inside.locator('#btn-font-inc').click();
  await inside.locator('#btn-font-inc').click();
  await expect.poll(height).toBe(desiredHeight(9, 13));
  expect(await sample(page, height, 1500)).toEqual([desiredHeight(9, 13)]);
  await inside.locator('#btn-font-dec').click();
  await inside.locator('#btn-font-dec').click();
  await inside.locator('#btn-font-dec').click();
  await expect.poll(height).toBe(desiredHeight(9, 10));
  expect(desiredHeight(9, 10)).toBeLessThan(desiredHeight(9, 13));
});

test('a pad that never loads leaves the frame where the page put it, still', async ({ page }) => {
  const { height, blocked } = await open(page, 9, true);
  await page.waitForTimeout(1000);
  expect(blocked.count).toBeGreaterThan(0); // (the pad's own page really was refused)
  const first = await height();
  expect(first).toBe(desiredHeight(9, 11)); // (the page's own number, the same as the pad's)
  expect(await sample(page, height, 4000)).toEqual([first]);
});

test('the options follow # (one address for every question), and the pad reads them from there', async ({ page }) => {
  const { frame, height, inside } = await open(page, 9);
  await expect(inside.locator('#btn-run')).toBeVisible();
  const src = (await frame.getAttribute('src'))!;
  expect(src).toBe(`${PAD}/#sync=true&rows=9`);
  await expect(inside.locator('body')).toHaveClass(/is-sync-enabled/); // (sync=true was read from after the #)
  await expect.poll(height).toBe(desiredHeight(9, 11)); // (and so were the rows)
});
