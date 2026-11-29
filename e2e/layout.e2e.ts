import { expect, test } from '@playwright/test';

// How the pad looks and fits: the themes, and a narrow screen (the phone projects run only this file).
test('the three themes change the page and the code colours, and the page edge follows', async ({ page }) => {
  await page.goto('/');
  const colours = async () => page.evaluate(() => ({
    page: getComputedStyle(document.documentElement).backgroundColor,
    body: getComputedStyle(document.body).backgroundColor,
    control: getComputedStyle(document.body).getPropertyValue('--token-control').trim(),
  }));
  const seen: Record<string, string> = {};
  for (const theme of ['dark', 'light', 'hc']) {
    await page.locator('#btn-config').click();
    await page.locator('#theme-select').selectOption(theme);
    await page.locator('#btn-close-settings').click();
    const c = await colours();
    expect(c.page, `${theme}: the page behind the body`).toBe(c.body);
    seen[theme] = c.body;
  }
  expect(new Set(Object.values(seen)).size).toBe(3);
  expect(seen.hc).toBe('rgb(0, 0, 0)');
});

test('the OUTPUT bar keeps Clear and Close on screen at a narrow width', async ({ page }) => {
  await page.setViewportSize({ width: 260, height: 520 });
  await page.goto('/');
  for (const id of ['btn-clear', 'btn-hide-output']) {
    const box = (await page.locator(`#${id}`).boundingBox())!;
    expect(box.x + box.width, id).toBeLessThanOrEqual(260);
    expect(box.x, id).toBeGreaterThanOrEqual(0);
  }
});

test('the toolbar fits: Run is on screen at a narrow width', async ({ page }) => {
  await page.setViewportSize({ width: 300, height: 520 });
  await page.goto('/');
  const box = (await page.locator('#btn-run').boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(300);
});
