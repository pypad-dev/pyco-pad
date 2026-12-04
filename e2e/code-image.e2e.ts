import { expect, test } from '@playwright/test';
import { encode } from '../src/code-image/format';

// The older iframe form of a code image (docs/CODE-IMAGE.md): every image asks for the same page, `code-image.html`, and its own code is after the # (which is not part of the address
// a browser keeps a page under). So one kept page serves every image, and each frame draws what its own # says.
test('two frames of the same code-image page, with different # codes, each draw their own image', async ({ page }) => {
  const first = encode('print("first")');
  const second = encode('for i in range(3):\n    print(i)');
  await page.goto('/code-image.html#' + encode('x')); // (any page of the site, so the frames' relative addresses resolve)
  await page.setContent(`<iframe id="a" src="/code-image.html#${first}&alt=One" width="400" height="80"></iframe><iframe id="b" src="/code-image.html#${second}&alt=Two" width="400" height="120"></iframe>`);
  const a = page.frameLocator('#a').locator('canvas[role="img"]');
  const b = page.frameLocator('#b').locator('canvas[role="img"]');
  await expect(a).toHaveAttribute('aria-label', 'One');
  await expect(b).toHaveAttribute('aria-label', 'Two');
  const sizes = await Promise.all([a, b].map((c) => c.evaluate((el: HTMLCanvasElement) => el.height)));
  expect(sizes[1]).toBeGreaterThan(sizes[0]); // (three lines of code are taller than one: not the same picture)
});

test('the helper, run in the pad, prints both options, each with its note', async ({ page }) => {
  await page.goto('/code-image.html');
  await page.locator('#btn-run').click();
  const output = page.locator('#output');
  await expect(output).toContainText('<div data-code-image="');
  await expect(output).toContainText('OPTION 1');
  await expect(output).toContainText('has no iframe at all');
  await expect(output).toContainText('OPTION 2');
  await expect(output).toContainText('<iframe src="');
  await expect(output).toContainText('There is no page request per image, so nothing needs caching.');
});
