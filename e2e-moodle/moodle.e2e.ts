import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { LEAST_HEIGHT } from '../src/frame-sizing';

// The pad in a real Moodle, by hand (docs/TESTING-MOODLE.md): the question's text gets the quiz script from the dev server, and a teacher's preview attempt is gone through: the frame, its
// height, typing and Run, the answer reaching Moodle's answer box, and the answer still there after moving to another page and back. Run once for each strategy (the toggle, and the plain swap).
const MOODLE = process.env.MOODLE_URL ?? 'http://localhost:8000';
const CONTAINER = process.env.MOODLE_CONTAINER ?? 'moodle-docker-webserver-1';
const QUESTION = process.env.MOODLE_QUESTION ?? '7';
const CMID = process.env.MOODLE_CMID ?? '1';
// The saved login of the admin (made by PyNote's `npm run moodle:login`, which nobody types a password for)
const SESSION = process.env.MOODLE_SESSION ?? join(homedir(), 'pynote/pynote/.moodle-session.json');
const SCRIPT = process.env.PAD_SCRIPT ?? 'http://localhost:5199/pycopad-mdl-quiz.js';

function setQuestion(attributes: string) {
  const dir = mkdtempSync(join(tmpdir(), 'pycopad-moodle-'));
  const file = join(dir, 'question.html');
  writeFileSync(file, `<p>PycoPad test question.</p>\n<script src="${SCRIPT}" data-create-pad ${attributes}></script>\n`);
  execFileSync('docker', ['cp', file, `${CONTAINER}:/tmp/pycopad-question.html`]);
  execFileSync('docker', ['cp', 'e2e-moodle/prepare.php', `${CONTAINER}:/tmp/pycopad-prepare.php`]);
  execFileSync('docker', ['exec', CONTAINER, 'php', '/tmp/pycopad-prepare.php', QUESTION], { stdio: 'inherit' });
}

/** With the toggle strategy the answer box shows first; the button switches to the pad (and the choice is kept for the pages that follow). */
async function showPad(page: Page) {
  const toggle = page.getByRole('button', { name: 'Switch to Code Pad' });
  if (await toggle.count()) {
    await expect(toggle).toBeEnabled({ timeout: 30_000 });
    await toggle.click();
  }
}

/** Opens a preview attempt and goes to the page whose question has the pad (the quiz has other questions too). */
async function openAttempt(page: Page) {
  await page.goto(`${MOODLE}/mod/quiz/view.php?id=${CMID}`);
  await page.getByRole('button', { name: /Preview quiz|Continue the last preview|Re-attempt quiz/ }).first().click();
  await expect(page).toHaveURL(/attempt\.php/);
  for (let i = 0; i < 10; i++) {
    if (await page.locator('iframe[data-lms-widget]').count()) return;
    await page.waitForTimeout(1500);
    if (await page.locator('iframe[data-lms-widget]').count()) return;
    const next = page.getByRole('button', { name: /^Next page$/ }).or(page.locator('input[value="Next page"]'));
    if (!(await next.count())) break;
    await next.first().click();
  }
}

test.beforeAll(async () => {
  const up = await fetch(`${MOODLE}/login/index.php`).then((r) => r.ok).catch(() => false);
  test.skip(!up, `Moodle is not running at ${MOODLE} (docs/TESTING-MOODLE.md)`);
  test.skip(!existsSync(SESSION), `No saved login at ${SESSION}: run  npm run moodle:login  in PyNote (docs/TESTING-MOODLE.md)`);
});

for (const [name, attributes] of [['toggle strategy (the default)', ''], ['plain swap strategy', 'data-strategy="default"']] as const) {
  test.describe(name, () => {
    test.describe.configure({ mode: 'serial' });
    let page: Page;

    test.beforeAll(async ({ browser }) => {
      setQuestion(attributes);
      const context = await browser.newContext({ storageState: SESSION });
      page = await context.newPage();
    });
    test.afterAll(async () => { await page.context().close(); });

    const pad = () => page.frameLocator('iframe[data-lms-widget]').first();
    const answerBox = () => page.locator('textarea[name$="_answer"]').first();
    const frameHeight = () => page.locator('iframe[data-lms-widget]').first().evaluate((el) => Math.round(el.getBoundingClientRect().height));

    test('1. the attempt page has the pad in a frame from the dev server, tall enough and staying still', async () => {
      await openAttempt(page);
      const frame = page.locator('iframe[data-lms-widget]').first();
      // (the pad comes from the folder the quiz script came from)
      const folder = SCRIPT.slice(0, SCRIPT.lastIndexOf('/') + 1);
      await expect(frame).toHaveAttribute('src', new RegExp('^' + folder.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '\\?sync=true'), { timeout: 30_000 });
      await showPad(page);
      await expect(pad().locator('#btn-run')).toBeVisible({ timeout: 30_000 });
      const seen = new Set<number>();
      for (let i = 0; i < 8; i++) { seen.add(await frameHeight()); await page.waitForTimeout(400); }
      expect([...seen].length, `heights seen: ${[...seen]}`).toBe(1);
      expect([...seen][0]).toBeGreaterThanOrEqual(LEAST_HEIGHT);
    });

    test('2. typing in the pad and running it works, and the code reaches Moodle\'s answer box', async () => {
      await pad().locator('#editing').click();
      await page.keyboard.insertText('print("from moodle")');
      await pad().locator('#btn-run').click();
      await expect(pad().locator('#output')).toContainText('from moodle');
      await expect(pad().locator('#output')).toContainText('>>> Finished');
      await expect.poll(async () => answerBox().inputValue(), { timeout: 20_000 }).toContain('print("from moodle")');
    });

    test('3. the pad says its theme, and the frame behind it follows', async () => {
      await pad().locator('#btn-config').click();
      await pad().locator('#theme-select').selectOption('light');
      await pad().locator('#btn-close-settings').click();
      await expect.poll(() => page.locator('iframe[data-lms-widget]').first().evaluate((el) => (el as HTMLElement).style.background), { timeout: 10_000 }).toContain('243');
      await pad().locator('#btn-config').click();
      await pad().locator('#theme-select').selectOption('dark');
    });

    test('4. the code is still there when the attempt is opened again (it came from Moodle)', async () => {
      await page.waitForTimeout(1500); // (a save reaches Moodle)
      await openAttempt(page);
      await showPad(page);
      await expect(pad().locator('#btn-run')).toBeVisible({ timeout: 30_000 });
      await expect.poll(async () => pad().locator('#editing').inputValue(), { timeout: 30_000 }).toContain('print("from moodle")');
    });
  });
}
