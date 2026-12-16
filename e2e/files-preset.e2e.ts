import { expect, test, type Page } from '@playwright/test';

// A link can start the file: `name=` gives it a name, `src=` a web address to fetch its code from (docs/PROTOCOL.md).

const nameText = (page: Page) => page.locator('#file-name-text');
const code = (page: Page) => page.locator('#editing').inputValue();
const stubClipboard = (page: Page) => page.addInitScript(() => { (navigator.clipboard as any).writeText = async (t: string) => { (window as any).__copied = t; }; });
const mod = async (page: Page) => ((await page.evaluate(() => (navigator as any).userAgentData?.platform ?? navigator.platform)).toLowerCase().includes('mac') ? 'Meta' : 'Control');

const serve = (page: Page, url: string, body: string, status = 200) =>
  page.route(url, (route) => route.fulfill({ status, contentType: 'text/plain', headers: { 'access-control-allow-origin': '*' }, body }));

test('name= names the file from the start, with .py added, and a download uses it', async ({ page }) => {
  await page.goto('/#name=lab1');
  await expect(nameText(page)).toHaveText('lab1.py');
  await expect(page.locator('#file-name')).not.toHaveClass(/is-placeholder/);
  await page.locator('#editing').click();
  await page.keyboard.type('print(1)');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#btn-download').click()]);
  expect(download.suggestedFilename()).toBe('lab1.py');
  await expect(page.locator('#file-name-dialog')).toBeHidden();
});

test('a name that is already .txt is kept, and one that is only junk is untitled.py', async ({ page }) => {
  await page.goto('/#name=notes.txt');
  await expect(nameText(page)).toHaveText('notes.txt');
  await page.goto('/#name=%2F%3A');
  await page.reload(); // (only the part after # changed, which is not a new page)
  await expect(nameText(page)).toHaveText('untitled.py');
});

test('the name can still be changed by the reader', async ({ page }) => {
  await page.goto('/#name=lab1.py');
  await page.locator('#file-name').click();
  await page.getByLabel('File name').fill('lab2');
  await page.keyboard.press('Enter');
  await expect(nameText(page)).toHaveText('lab2.py');
});

test('src= loads the code from a web address, and names the file after it', async ({ page }) => {
  await serve(page, 'https://files.test/course/lab1.py', 'x = 5\r\nprint(x)\r\n');
  await page.goto('/#src=' + encodeURIComponent('https://files.test/course/lab1.py'));
  await expect(nameText(page)).toHaveText('lab1.py');
  expect(await code(page)).toBe('x = 5\nprint(x)\n');
});

test('name= wins over the name in the address of src=', async ({ page }) => {
  await serve(page, 'https://files.test/course/lab1.py', 'print(1)');
  await page.goto('/#name=starter&src=' + encodeURIComponent('https://files.test/course/lab1.py'));
  await expect(nameText(page)).toHaveText('starter.py');
  expect(await code(page)).toBe('print(1)');
});

test('the code in the link wins over src=', async ({ page }) => {
  let asked = false;
  await page.route('https://files.test/a.py', (route) => { asked = true; return route.fulfill({ status: 200, body: 'from the web', headers: { 'access-control-allow-origin': '*' } }); });
  await page.goto('/#src=' + encodeURIComponent('https://files.test/a.py') + '&b=' + Buffer.from('from the link').toString('base64'));
  await expect.poll(() => code(page)).toBe('from the link');
  await page.waitForTimeout(300);
  expect(asked).toBe(false);
  expect(await code(page)).toBe('from the link');
});

test('a file that cannot be loaded leaves the pad empty and says so', async ({ page }) => {
  await serve(page, 'https://files.test/missing.py', 'no', 404);
  await page.goto('/#src=' + encodeURIComponent('https://files.test/missing.py'));
  await expect(page.locator('#edit-notice-text')).toContainText('Could not load missing.py');
  expect(await code(page)).toBe('');
  await expect(nameText(page)).toHaveText('untitled');
});

test('a file that is not text, or too big, is refused', async ({ page }) => {
  await serve(page, 'https://files.test/bin.py', 'a\u0000b');
  await page.goto('/#src=' + encodeURIComponent('https://files.test/bin.py'));
  await expect(page.locator('#edit-notice-text')).toContainText('does not look like a text file');
  await serve(page, 'https://files.test/big.py', 'x'.repeat(1_000_001));
  await page.goto('/#src=' + encodeURIComponent('https://files.test/big.py'));
  await page.reload();
  await expect(page.locator('#edit-notice-text')).toContainText('too big');
  expect(await code(page)).toBe('');
});

test('src= must be a web address', async ({ page }) => {
  await page.goto('/#src=' + encodeURIComponent('javascript:alert(1)'));
  await expect(page.locator('#edit-notice-text')).toContainText('not a web address');
  expect(await code(page)).toBe('');
});

test('the reader has started typing before it arrives: their code is kept', async ({ page }) => {
  await page.route('https://files.test/slow.py', async (route) => {
    await new Promise((r) => setTimeout(r, 600));
    await route.fulfill({ status: 200, body: 'from the web', headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto('/#src=' + encodeURIComponent('https://files.test/slow.py'));
  await page.locator('#editing').click();
  await page.keyboard.type('mine');
  await page.waitForTimeout(900);
  expect(await code(page)).toBe('mine');
});

test('code that came with the link is where the file starts: opening a file does not ask', async ({ page }) => {
  await page.goto('/#name=lab1&b=' + Buffer.from('print(1)').toString('base64'));
  await page.keyboard.press(`${await mod(page)}+o`);
  await expect(page.locator('#file-confirm')).toBeHidden();
});

test('Share carries the name of a named file, and nothing for an unnamed one', async ({ page }) => {
  await stubClipboard(page);
  await page.goto('/#name=lab1');
  await page.locator('#editing').click();
  await page.keyboard.type('print(1)');
  await page.locator('#btn-share').click();
  expect(new URL(await page.evaluate(() => (window as any).__copied)).hash).toMatch(/^#name=lab1\.py&c=[^&]+$/);
  await page.goto('/');
  await page.locator('#editing').click();
  await page.keyboard.type('print(2)');
  await page.locator('#btn-share').click();
  expect(new URL(await page.evaluate(() => (window as any).__copied)).hash).toMatch(/^#c=[^&]+$/);
});

test('neither option does anything where the bar is off', async ({ page }) => {
  await serve(page, 'https://files.test/a.py', 'from the web');
  await page.goto('/#files=false&name=lab1&src=' + encodeURIComponent('https://files.test/a.py'));
  await expect(page.locator('#code-bar')).toBeHidden();
  await page.waitForTimeout(300);
  expect(await code(page)).toBe('');
});
