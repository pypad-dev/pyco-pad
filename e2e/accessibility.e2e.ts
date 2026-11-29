import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// axe-core's automated checks (names, roles, contrast, focus order, duplicate ids...) on the pad, in each theme, in both editors, and with each panel open.
// They find roughly a third of accessibility problems; the by-hand checks in docs/TESTING-BROWSERS.md find the rest.
const scan = async (page: Page, where: string) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const report = violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n   ${v.nodes.slice(0, 4).map((n) => n.target.join(' ') + ' — ' + (n.any[0]?.message ?? n.failureSummary?.split('\n')[1] ?? '')).join('\n   ')}`);
  expect(report, where).toEqual([]);
};

for (const editor of ['textarea', 'cm6'] as const) {
  for (const theme of ['dark', 'light', 'hc']) {
    test(`${editor} editor, ${theme} theme: the pad has no automated accessibility violations`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('py_ide_theme', t), theme);
      await page.goto(`/?editor=${editor}`);
      await page.locator(editor === 'cm6' ? '.cm-content' : '#editing').click();
      await page.keyboard.type('x = str(1) + "2"  # a comment\nprint(f"{x}")');
      await page.keyboard.press('Shift+Enter');
      await expect(page.locator('#output')).toContainText('12');
      await scan(page, 'the pad with code and output');
    });
  }
}

test('the panels that open over the pad have no violations either', async ({ page }) => {
  await page.goto('/');
  await page.locator('#btn-edit-menu').click();
  await scan(page, 'the edit menu open');
  await page.keyboard.press('Escape');
  await page.locator('#btn-config').click();
  await scan(page, 'Settings open');
  await page.locator('#btn-close-settings').click();
});
