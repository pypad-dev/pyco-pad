import { expect, test, type Page } from '@playwright/test';

// A link can ask for a theme and a layout (for that visit only), and Share can put them in the link if Settings says to.

const copied = (page: Page) => page.evaluate(() => (window as any).__copied as string);
async function visit(page: Page, hash = '') {
  await page.addInitScript(() => { (navigator.clipboard as any).writeText = async (text: string) => { (window as any).__copied = text; }; });
  await page.goto('/' + hash);
}
const layoutOf = (page: Page) => page.evaluate(() => document.documentElement.dataset.layout);
const themeOf = (page: Page) => page.evaluate(() => document.documentElement.className);

test('a link can ask for the light theme and the stacked layout, for that visit only', async ({ page }) => {
  await visit(page, '#theme=light&layout=stack');
  await expect(page.locator('html')).toHaveClass(/theme-light/);
  expect(await layoutOf(page)).toBe('stack');
  expect(await page.evaluate(() => [localStorage.getItem('py_ide_theme'), localStorage.getItem('py_ide_layout')])).toEqual([null, null]);
});

test('a theme or layout the reader then chooses is kept as usual', async ({ page }) => {
  await visit(page, '#theme=light&layout=stack');
  await page.locator('#btn-layout').click();
  expect(await page.evaluate(() => localStorage.getItem('py_ide_layout'))).toBe('2');
  await page.locator('#btn-config').click();
  await page.locator('#theme-select').selectOption('hc');
  expect(await page.evaluate(() => localStorage.getItem('py_ide_theme'))).toBe('hc');
});

test('a name that is not a theme or layout is ignored', async ({ page }) => {
  await visit(page, '#theme=pink&layout=diagonal');
  expect(await themeOf(page)).not.toMatch(/theme-/);
  expect(await layoutOf(page)).toBe('side');
});

test('by default Share copies the code and nothing else', async ({ page }) => {
  await visit(page);
  await page.keyboard.type('print(1)');
  await page.locator('#btn-share').click();
  expect(new URL(await copied(page)).hash).toMatch(/^#c=[^&]+$/);
});

test('with the setting on, Share also copies the theme and layout, and opening that link shows them', async ({ page }) => {
  await visit(page, '#theme=light&layout=stack'); // (any look will do: it is what is showing that is shared)
  await page.locator('#btn-config').click();
  await page.getByLabel('Share the theme and layout as well as the code').check();
  await page.locator('#btn-close-settings').click();
  await page.locator('#editing').click();
  await page.keyboard.type('print(2)');
  await page.locator('#btn-share').click();
  const link = await copied(page);
  expect(new URL(link).hash).toMatch(/^#theme=light&layout=stack&c=[^&]+$/);
  const other = await page.context().newPage();
  await other.goto(link);
  await expect(other.locator('html')).toHaveClass(/theme-light/);
  expect(await layoutOf(other)).toBe('stack');
});

test('the setting is not offered where Share is not (an answer box)', async ({ page }) => {
  await visit(page, '#sync=true');
  await page.locator('#btn-config').click();
  await expect(page.locator('#settings-modal')).toBeVisible();
  await expect(page.locator('#share-look-row')).toBeHidden();
  await expect(page.locator('#btn-share')).toBeHidden();
});

test('on a pad where Share is offered the setting is there, and off', async ({ page }) => {
  await visit(page);
  await page.locator('#btn-config').click();
  await expect(page.getByLabel('Share the theme and layout as well as the code')).not.toBeChecked();
});
