import { expect, test, type Page } from '@playwright/test';

// Python in a worker (?kernel=worker, docs/KERNEL.md): runs, errors, input(), and above all a program that never ends can be stopped, in every browser.
const open = async (page: Page, query = 'kernel=worker') => {
  await page.goto(`/?${query}`);
  await page.locator('#editing').click();
};
const output = (page: Page) => page.locator('#output');
const typeCode = async (page: Page, code: string) => {
  await page.keyboard.insertText(code);
};

test.describe('worker kernel', () => {
  test('runs code and says how long it took', async ({ page }) => {
    await open(page);
    await typeCode(page, 'print(1 + 2)');
    await page.locator('#btn-run').click();
    await expect(output(page)).toContainText('3');
    await expect(output(page)).toContainText(/>>> Finished in \d+ ms/);
  });

  test('shows an error from the code under a marker line', async ({ page }) => {
    await open(page);
    await typeCode(page, 'print(undefined_name)');
    await page.locator('#btn-run').click();
    await expect(output(page)).toContainText('>>> Error');
    await expect(output(page)).toContainText('NameError');
  });

  test('a program that never ends can be stopped: Run becomes Stop, and the page stays alive meanwhile', async ({ page }) => {
    await open(page);
    await typeCode(page, 'n = 0\nwhile True:\n    n += 1');
    await page.locator('#btn-run').click();
    await expect(page.locator('#btn-run')).toHaveText(/Stop/);
    // the page is not held up: the Settings panel still opens
    await page.locator('#btn-config').click();
    await expect(page.locator('#settings-modal')).toBeVisible();
    await page.locator('#btn-close-settings').click();
    await page.locator('#btn-run').click();
    await expect(output(page)).toContainText('>>> Stopped', { timeout: 10_000 });
    await expect(page.locator('#btn-run')).toHaveText(/Run/);
  });

  test('can be run again after a stop (a new worker if the old one was ended)', async ({ page }) => {
    await open(page);
    await typeCode(page, 'while True:\n    pass');
    await page.locator('#btn-run').click();
    await expect(page.locator('#btn-run')).toHaveText(/Stop/);
    await page.locator('#btn-run').click();
    await expect(output(page)).toContainText('>>> Stopped', { timeout: 10_000 });
    await page.locator('#editing').click();
    await page.keyboard.press('ControlOrMeta+a');
    await typeCode(page, 'print("again")');
    await page.locator('#btn-run').click();
    await expect(output(page)).toContainText('again');
  });

  test('input() asks in the output, and the answer goes to the code', async ({ page }) => {
    await open(page);
    await typeCode(page, 'name = input("Name? ")\nprint("Hi", name)');
    await page.locator('#btn-run').click();
    const field = page.locator('#output input.output-input');
    await expect(field).toBeVisible();
    await field.fill('Sam');
    await field.press('Enter');
    await expect(output(page)).toContainText('Hi Sam');
  });

  test('stopping while the code waits for input ends it as a stop, not an error', async ({ page }) => {
    await open(page);
    await typeCode(page, 'x = input("Wait: ")');
    await page.locator('#btn-run').click();
    await expect(page.locator('#output input.output-input')).toBeVisible();
    await page.locator('#btn-run').click();
    await expect(output(page)).toContainText('>>> Stopped', { timeout: 10_000 });
    await expect(output(page)).not.toContainText('>>> Error');
  });

  test('Safe Mode ends code that runs too long', async ({ page }) => {
    await page.goto('/?kernel=worker&safeMode=true');
    await page.locator('#editing').click();
    await typeCode(page, 'while True:\n    pass');
    await page.locator('#btn-run').click();
    await expect(output(page)).toContainText('Time limit exceeded', { timeout: 15_000 });
  });
});

test('the default (page) kernel is unchanged: Run stays Run while the code runs', async ({ page }) => {
  await open(page, '');
  await typeCode(page, 'print("page")');
  await page.locator('#btn-run').click();
  await expect(output(page)).toContainText('page');
  await expect(page.locator('#btn-run')).toHaveText(/Run/);
});
