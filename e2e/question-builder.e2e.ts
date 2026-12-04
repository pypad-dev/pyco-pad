import { expect, test } from '@playwright/test';

// The question builder (public/CodepadQuestionBuilder.html): a mark box for each question in the list on the left, the total under it, and a name for the set that names the files
// and comes back on import.
// Each open is a browser of its own with nothing saved (the builder keeps its work in the browser, and writes it again when its list of versions arrives, so clearing it in place is not safe)
const open = async (browser: import('@playwright/test').Browser) => {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/CodepadQuestionBuilder.html');
  return page;
};
const mark = (page: import('@playwright/test').Page, n: number) => page.locator('#toc-list li').nth(n).locator('.mk');
const setMarks = async (page: import('@playwright/test').Page, n: number, value: string) => {
  await page.locator('#toc-list li').nth(n).locator('button.sel').click();
  await page.getByLabel('Marked out of').fill(value);
};

test('each question shows its marks in the list, and the total follows what is set in the question', async ({ browser }) => {
  const page = await open(browser);
  await expect(page.locator('#toc-total')).toHaveText('Total: 1 mark across 1 question');
  await expect(mark(page, 0)).toHaveText('1');
  await expect(page.locator('#toc-list input')).toHaveCount(0); // (shown only: the marks are edited in the question)
  await page.locator('#toc-add').click();
  await page.locator('#toc-add').click();
  await setMarks(page, 1, '2.5');
  await setMarks(page, 2, '4');
  await expect(mark(page, 1)).toHaveText('2.5');
  await expect(mark(page, 2)).toHaveText('4');
  await expect(page.locator('#toc-total')).toHaveText('Total: 7.5 marks across 3 questions');
});

test('the "!" says what is wrong, all of it', async ({ browser }) => {
  const page = await open(browser);
  await expect(page.locator('#toc-list li .bad')).toHaveAttribute('title', 'content is empty.');
  await page.getByRole('textbox', { name: 'Question ID' }).fill('');
  await expect(page.locator('#toc-list li .bad')).toHaveAttribute('title', 'ID is required. content is empty.');
});

test('a mark that is not allowed counts as nothing, and the question needs attention', async ({ browser }) => {
  const page = await open(browser);
  await page.locator('#qpanel textarea').first().fill('Print *hello*'); // (an empty question always needs attention)
  await expect(page.locator('#toc-list li').first().locator('.bad')).toHaveCount(0);
  await setMarks(page, 0, '-1');
  await expect(page.locator('#toc-list li').first().locator('.bad')).toBeVisible();
  await expect(page.locator('#toc-list li').first().locator('.bad')).toHaveAttribute('title', 'marks must be a number, 0 or more.'); // (the message, on hover)
  await expect(page.locator('#toc-total')).toHaveText('Total: 0 marks across 1 question');
  await setMarks(page, 0, '2');
  await expect(page.locator('#toc-list li').first().locator('.bad')).toHaveCount(0);
});

test('the name of the set names the downloads, goes into the saved set and comes back on import', async ({ browser }) => {
  let page = await open(browser);
  await page.locator('#name').fill('Week 3: quiz');
  await page.locator('#toc-list li button.sel').click();
  await page.locator('#qpanel textarea').first().fill('Print *hello*');
  await page.getByRole('button', { name: /Export/ }).click();
  const json = page.waitForEvent('download');
  await page.locator('#ex-json').click();
  const saved = await json;
  expect(saved.suggestedFilename()).toBe('Week 3 quiz.json');
  const text = (await (await import('node:fs/promises')).readFile((await saved.path())!, 'utf8'));
  expect(JSON.parse(text).settings.name).toBe('Week 3: quiz');

  // a fresh builder reads it back (and an XML export carries the name too)
  page = await open(browser);
  await page.locator('#file').setInputFiles({ name: 'whatever.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(page.locator('#name')).toHaveValue('Week 3: quiz');

  await page.getByRole('button', { name: /Export/ }).click();
  const xml = page.waitForEvent('download');
  await page.locator('#ex-xml').click();
  const file = await xml;
  expect(file.suggestedFilename()).toBe('Week 3 quiz.xml');
  const xmlText = await (await import('node:fs/promises')).readFile((await file.path())!, 'utf8');
  expect(xmlText).toContain('<!-- codepad-set: Week 3 quiz -->');

  page = await open(browser);
  await page.locator('#file').setInputFiles({ name: 'other.xml', mimeType: 'application/xml', buffer: Buffer.from(xmlText) });
  await expect(page.locator('#name')).toHaveValue('Week 3 quiz');
});

test('a file with no name inside gives its file name, and an unnamed set keeps the old download names', async ({ browser }) => {
  let page = await open(browser);
  const set = JSON.stringify({ questions: [{ id: 'Q1', marks: 1, content: 'x' }], settings: {} });
  await page.locator('#file').setInputFiles({ name: 'Midterm.json', mimeType: 'application/json', buffer: Buffer.from(set) });
  await expect(page.locator('#name')).toHaveValue('Midterm');
  page = await open(browser);
  await page.getByRole('button', { name: /Export/ }).click();
  const json = page.waitForEvent('download');
  await page.locator('#ex-json').click();
  expect((await json).suggestedFilename()).toBe('moodle-question-set.json');
});

test('marks are kept as numbers, not text, as they are typed and when an older set with text is opened', async ({ browser }) => {
  const page = await open(browser);
  await setMarks(page, 0, '2.5');
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('moodle_xml_builder_v1')!).questions.map((q: { marks: unknown }) => typeof q.marks + ':' + q.marks));
  expect(await stored()).toEqual(['number:2.5']);
  // a set saved by an older builder, with the marks as text, comes in as numbers
  const old = JSON.stringify({ questions: [{ id: 'Q1', marks: '3', content: 'x' }, { id: 'Q2', marks: ' 1.5 ', content: 'y' }, { id: 'Q3', marks: 'lots', content: 'z' }], settings: {} });
  await page.locator('#file').setInputFiles({ name: 'old.json', mimeType: 'application/json', buffer: Buffer.from(old) });
  await expect(page.locator('#toc-total')).toHaveText('Total: 5.5 marks across 3 questions'); // (3 + 1.5 + the default 1 for what is not a number)
  expect(await stored()).toEqual(['number:3', 'number:1.5', 'number:1']);
});

test('a question with the code image element is reported when the version cannot draw it', async ({ browser }) => {
  const page = await open(browser);
  await page.locator('#qpanel textarea').first().fill('What does this print?\n\n<div data-code-image="cHJpbnQoMSk">Code, shown as an image by the PycoPad script</div>');
  await page.getByRole('button', { name: /Settings/ }).click();
  await page.locator('#version').evaluate((select: HTMLSelectElement) => { select.add(new Option('v1.1.1', 'v1.1.1')); select.value = 'v1.1.1'; select.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.keyboard.press('Escape');
  await expect(page.locator('#errors')).toContainText('the code image element needs PycoPad 1.2.0 or later');
  await expect(page.locator('#toc-list li .bad')).toHaveAttribute('title', /code image element needs PycoPad 1\.2\.0/);
  await page.getByRole('button', { name: /Settings/ }).click();
  await page.locator('#version').evaluate((select: HTMLSelectElement) => { select.add(new Option('v1.2.0', 'v1.2.0')); select.value = 'v1.2.0'; select.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.keyboard.press('Escape');
  await expect(page.locator('#errors')).not.toContainText('code image element');
});
