import { expect, test, type Page } from '@playwright/test';

// The setup page (public/setup.html, docs/SETUP-CHECK.md): starts each Python engine in a hidden frame of the pad, fetches the files of the folder, and reports each step. Served here
// as /setup.html (a release is served at <folder>/setup); a development copy has no files.json, so tests that look at `files` answer for it.
test.setTimeout(120_000);

const finished = (page: Page, state: 'done' | 'failed' = 'done') => expect(page.locator('body')).toHaveAttribute('data-setup-state', state, { timeout: 100_000 });
const check = (page: Page, id: string) => page.locator(`#checks tr[data-check="${id}"]`);
const listing = (page: Page, paths: string[]) => page.route('**/files.json', (route) => route.fulfill({ json: { files: paths.map((path) => ({ path, bytes: 1 })) } }));

test('both engines start and run a statement, and the summary says all passed', async ({ page }) => {
  await page.goto('/setup.html?load=skulpt+worker');
  await finished(page);
  await expect(page.locator('#summary')).toContainText('All checks passed');
  await expect(check(page, 'skulpt')).toHaveAttribute('data-state', 'done');
  await expect(check(page, 'worker')).toHaveAttribute('data-state', 'done');
  await expect(page.locator('#core .tag[data-state="done"]')).toHaveCount(2);
  await expect(page.locator('#core .tag')).toHaveCount(2);
  await expect(page.locator('#panel iframe')).toHaveCount(0); // (the worker's frame is removed when its check is done, which ends the worker)
  await expect(page.locator('#pad iframe')).toHaveCount(1); // (the page engine's stays, as the example pad)
});

test('the code image is drawn, and the example pad is on the page and has run', async ({ page }) => {
  await page.goto('/setup.html?load=image+skulpt');
  await finished(page);
  await expect(check(page, 'image')).toHaveAttribute('data-state', 'done');
  await expect(page.locator('#image canvas')).toBeVisible();
  const pad = page.frameLocator('#pad iframe');
  await expect(pad.locator('#btn-run')).toBeVisible();
  await expect(pad.locator('#output')).toContainText('ok');
});

test('the code image check fails, saying so, when code-images.js cannot be loaded', async ({ page }) => {
  await page.route('**/code-images.js', (route) => route.fulfill({ status: 404 }));
  await page.goto('/setup.html?load=image');
  await finished(page, 'failed');
  await expect(check(page, 'image')).toContainText('code-images.js did not load');
  await expect(page.locator('#problems li')).toContainText('did not pass: code-images.js did not load');
});

test('the example is left out when no check uses it', async ({ page }) => {
  await page.goto('/setup.html?load=worker');
  await finished(page);
  await expect(page.locator('#example')).toBeHidden();
});

test('the page takes the pad\'s theme from this browser', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('py_ide_theme', 'light'));
  await page.goto('/setup.html?start=0');
  await expect(page.locator('html')).toHaveClass(/theme-light/);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(243, 243, 243)');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('PythonCodepad Setup');
});

test('with no theme chosen the page follows the computer: light or dark', async ({ browser }) => {
  for (const [scheme, background] of [['light', 'rgb(243, 243, 243)'], ['dark', 'rgb(46, 46, 46)']] as const) {
    const context = await browser.newContext({ colorScheme: scheme });
    const page = await context.newPage();
    await page.goto('/setup.html?start=0');
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), scheme).toBe(background);
    await context.close();
  }
});

test('a theme chosen in the pad wins over the computer\'s setting', async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: 'light' });
  await context.addInitScript(() => localStorage.setItem('py_ide_theme', 'dark'));
  const page = await context.newPage();
  await page.goto('/setup.html?start=0');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(46, 46, 46)');
  await context.close();
});

test('a check that does not exist is reported, and the others still run', async ({ page }) => {
  await page.goto('/setup.html?load=bogus+skulpt');
  await finished(page, 'failed');
  await expect(check(page, 'bogus')).toHaveAttribute('data-state', 'failed');
  await expect(check(page, 'skulpt')).toHaveAttribute('data-state', 'done');
  await expect(page.locator('#summary')).toContainText('1 check reported a problem');
  await expect(page.locator('#problems li')).toHaveCount(1);
});

test('a folder with no list of files fails the files check and says why', async ({ page }) => {
  await page.goto('/setup.html?load=files');
  await finished(page, 'failed');
  await expect(check(page, 'files')).toContainText('No list of files');
  await expect(page.locator('#filesBox')).toBeHidden();
});

test('a file that cannot be loaded is named, and the list shows it', async ({ page }) => {
  await listing(page, ['setup.html', 'no-such-file.js']);
  await page.route('**/no-such-file.js', (route) => route.fulfill({ status: 404 })); // (the development server answers any address with a page)
  await page.goto('/setup.html?load=files');
  await finished(page, 'failed');
  await expect(check(page, 'files')).toContainText('1 of 2 not loaded (no-such-file.js)');
  await expect(page.locator('#files tr', { hasText: 'no-such-file.js' })).toContainText('not loaded');
  await expect(page.locator('#files tr', { hasText: 'setup.html' })).toContainText('loaded');
});

test('the details are closed until opened, and Run again runs the checks again', async ({ page }) => {
  await page.goto('/setup.html?load=skulpt');
  await finished(page);
  await expect(page.locator('#technical')).not.toHaveAttribute('open', '');
  await expect(page.locator('#checks')).toBeHidden();
  await page.locator('#technical > summary').click();
  await expect(check(page, 'skulpt')).toContainText('passed');
  await page.getByRole('button', { name: 'Run again' }).click();
  await finished(page);
  await expect(check(page, 'skulpt')).toHaveAttribute('data-state', 'done');
});

test('the embed button gives the iframe HTML with the current choice of checks', async ({ page }) => {
  await page.goto('/setup.html?load=files+worker&start=0');
  await page.locator('#technical > summary').click(); // (the button is in the technical details)
  await page.getByRole('button', { name: /Copy iframe HTML/ }).click();
  expect(await page.locator('#embed').inputValue()).toMatch(/^<iframe src="[^"]*\/setup\.html\?load=files\+worker"/);
});

// A course page with the quiz script's data-preload shows the setup page in a frame, which finishes and tells the page. Both addresses are made up and answered by routes (see frame-height.e2e.ts).
const HOST = 'http://host.test';
const PAD = 'http://pad.test';
async function coursePage(page: Page, attribute: string) {
  await page.route(`${PAD}/**`, async (route) => {
    const url = route.request().url().replace(PAD, 'http://localhost:5199').replace(/^http:\/\/localhost:5199\/setup(\?|$)/, 'http://localhost:5199/setup.html$1'); // (a release answers /setup with setup.html)
    await route.fulfill({ response: await route.fetch({ url, headers: { ...route.request().headers(), host: 'localhost:5199' } }) });
  });
  await page.route(`${HOST}/course`, (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><title>Course</title><body><p>Before the test</p><script src="${PAD}/pycopad-mdl-quiz.js" ${attribute}></script></body>` }));
  await page.addInitScript(() => { (window as any).__setup = null; window.addEventListener('message', (e) => { if (e.data?.type === 'PYCOPAD_SETUP') (window as any).__setup = e.data.payload; }); });
  await page.goto(`${HOST}/course`);
  return { frame: page.locator('iframe[title="PythonCodepad setup check"]'), inside: page.frameLocator('iframe[title="PythonCodepad setup check"]') };
}

test('data-preload with a value passes the choice on, and the frame tells the course page how it went', async ({ page }) => {
  const { frame, inside } = await coursePage(page, 'data-preload="skulpt"');
  await expect(frame).toHaveAttribute('src', /\/setup\?load=skulpt$/);
  await expect(inside.locator('body')).toHaveAttribute('data-setup-state', 'done', { timeout: 100_000 });
  const told = (await (await page.waitForFunction(() => (window as any).__setup, null, { timeout: 30_000 })).jsonValue()) as { ok: boolean; checks: { id: string }[] };
  expect(told.ok).toBe(true);
  expect(told.checks.map((c) => c.id)).toEqual(['skulpt']);
  await expect(inside.locator('#checks tr[data-check="worker"]')).toHaveCount(0); // (not asked for)
});

test('data-preload alone asks for every check', async ({ page }) => {
  const { frame } = await coursePage(page, 'data-preload');
  await expect(frame).toHaveAttribute('src', /\/setup$/);
});

test('the frame in a course page grows with the page: the details opened show in full', async ({ page }) => {
  const { frame, inside } = await coursePage(page, 'data-preload="skulpt"');
  await expect(inside.locator('body')).toHaveAttribute('data-setup-state', 'done', { timeout: 100_000 });
  const height = () => frame.evaluate((f) => Math.round(f.getBoundingClientRect().height));
  const closed = await height();
  await inside.locator('#technical > summary').click();
  await expect.poll(height).toBeGreaterThan(closed + 30);
  const inner = await inside.locator('body').evaluate((b) => b.getBoundingClientRect().height); // (the frame is on another origin: read through the locator)
  expect(Math.abs((await height()) - inner)).toBeLessThan(6); // (no taller than it needs)
});
