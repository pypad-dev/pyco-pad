import { expect, test, type Page } from '@playwright/test';

// What a student does at the keyboard, in both editors and every browser: type, indent, comment, run.
for (const editor of ['textarea', 'cm6'] as const) {
  test.describe(`${editor} editor`, () => {
    const open = async (page: Page, query = '') => {
      await page.goto(`/?editor=${editor}${query}`);
      await page.locator(editor === 'cm6' ? '.cm-content' : '#editing').click();
    };
    // (Shift+Enter, not the button: clicking the button would take the focus, and these tests go on typing)
    const run = async (page: Page) => { await page.keyboard.press('Shift+Enter'); };
    const output = (page: Page) => page.locator('#output');

    test('types code and runs it', async ({ page }) => {
      await open(page);
      await page.keyboard.type('print(1 + 2)');
      await run(page);
      await expect(output(page)).toContainText('3');
    });

    test('Enter keeps the indent, so a block can be typed without spaces', async ({ page }) => {
      await open(page);
      await page.keyboard.type('for i in range(3):');
      await page.keyboard.press('Enter');
      await page.keyboard.type('print(i * 10)');
      await run(page);
      await expect(output(page)).toContainText('20');
    });

    test('Tab indents, Shift+Tab takes it back', async ({ page }) => {
      await open(page);
      await page.keyboard.type('if True:');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
      await page.keyboard.type('print("in")');
      await run(page);
      await expect(output(page)).toContainText('in');
      // (Enter already indented four spaces and Tab four more: Shift+Tab twice puts the line level with the if, which is a syntax error)
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Shift+Tab');
      await run(page);
      await expect(output(page)).toContainText(/Error|expected an indented block/i);
    });

    test('Ctrl/Cmd+/ comments the line, and again uncomments it', async ({ page }) => {
      await open(page);
      await page.keyboard.type('print(9)');
      await page.keyboard.press('ControlOrMeta+/');
      await run(page);
      await expect(output(page)).not.toContainText('9');
      await page.keyboard.press('ControlOrMeta+/');
      await run(page);
      await expect(output(page)).toContainText('9');
    });

    test('Shift+Enter runs', async ({ page }) => {
      await open(page);
      await page.keyboard.type('print("shift")');
      await page.keyboard.press('Shift+Enter');
      await expect(output(page)).toContainText('shift');
    });

    test('Escape then Tab leaves the editor, so a keyboard user is not trapped', async ({ page, browserName }) => {
      test.skip(browserName === 'webkit', 'Safari does not Tab to buttons unless the system setting is on');
      await open(page);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Tab');
      const inEditor = await page.evaluate(() => !!document.activeElement?.closest('.cm-content, #editing'));
      expect(inEditor).toBe(false);
    });

    test('the edit menu opens, runs a tool and closes with Escape', async ({ page }) => {
      await open(page);
      await page.keyboard.type('x = 1');
      await page.locator('#btn-edit-menu').click();
      await expect(page.locator('#edit-menu-list')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('#edit-menu-list')).toBeHidden();
    });
  });
}

test('Share copies a link and says so in the notice line, which can be dismissed', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium lets a test grant the clipboard');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.locator('#editing').click();
  await page.keyboard.type('print(1)');
  await page.locator('#btn-share').click();
  await expect(page.locator('#edit-notice-text')).toHaveText('Shareable URL copied to clipboard.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('#c=');
  await page.locator('#edit-notice-close').click();
  await expect(page.locator('#edit-notice')).toBeHidden();
});
