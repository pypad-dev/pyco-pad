import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

// The CODE bar (docs/PROTOCOL.md, `files`): a name for the file and a download button; opening a file from the menu, Ctrl+O or by dropping it; and when the bar is there at all.
// The code lives in the browser, so there is no saved or unsaved: Download makes a copy, the same in every browser, and the only warning is before the code is replaced.

const FILE = { name: 'hello.py', mimeType: 'text/x-python', buffer: Buffer.from('print("hello")\n') };

for (const editor of ['textarea', 'cm6'] as const) {
  test.describe(`${editor} editor`, () => {
    const box = (page: Page) => page.locator(editor === 'cm6' ? '.cm-content' : '#editing');
    const code = async (page: Page) => (editor === 'cm6' ? await box(page).innerText() : await box(page).inputValue()).replace(/\n+$/, '').replace(/^# write python code here.*$/, ''); // (without the line end a file ends with, and the empty editor's hint)
    const nameButton = (page: Page) => page.locator('#file-name');
    const nameText = (page: Page) => page.locator('#file-name-text');
    // the key the pad treats as its shortcut key: it asks the browser's own platform, which is not always the machine's (Playwright's headless browsers say Windows)
    const mod = (page: Page) => page.evaluate(() => (/mac|iphone|ipad/i.test((navigator as any).userAgentData?.platform || navigator.platform) ? 'Meta' : 'Control'));
    const confirmButton = (page: Page, name: string) => page.locator('#file-confirm .dialog-buttons').getByRole('button', { name });

    const visit = async (page: Page, query = '') => {
      await page.goto(`/?editor=${editor}${query}`);
      await box(page).click();
    };
    const openViaMenu = async (page: Page, file = FILE) => {
      await page.locator('#btn-edit-menu').click();
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('menuitem', { name: /^Open file/ }).click()]);
      await chooser.setFiles(file);
    };
    const downloaded = async (page: Page, press: () => Promise<void>) => {
      const [download] = await Promise.all([page.waitForEvent('download'), press()]);
      return { name: download.suggestedFilename(), text: await readFile((await download.path())!, 'utf8') };
    };
    const drop = (page: Page, file: { name: string; text: string }, ...more: { name: string; text: string }[]) =>
      box(page).evaluate((el, files) => {
        const transfer = new DataTransfer();
        for (const f of files) transfer.items.add(new File([f.text], f.name));
        for (const type of ['dragenter', 'dragover', 'drop']) el.dispatchEvent(new DragEvent(type, { dataTransfer: transfer, bubbles: true, cancelable: true }));
      }, [file, ...more]);

    test.describe('when the bar is there', () => {
      test('it is for a pad that is the whole page: a quiet untitled, a download button, and the file items in the menu', async ({ page }) => {
        await visit(page);
        await expect(page.locator('#code-bar')).toBeVisible();
        await expect(page.locator('#code-title')).toHaveText('CODE:');
        await expect(nameText(page)).toHaveText('untitled');
        await expect(nameButton(page)).toHaveClass(/is-placeholder/);
        await expect(page.locator('#btn-download')).toHaveAttribute('aria-label', 'Download (asks for a name first)');
        await expect(page.locator('#btn-open')).toHaveCount(0); // (Open is in the menu, on Ctrl+O, and by dropping a file)
        await expect(page.locator('#file-dot')).toHaveCount(0); // (the code lives in the browser: there is no unsaved)
        await page.locator('#btn-edit-menu').click();
        await expect(page.getByRole('menuitem', { name: /^New file/ })).toBeVisible();
        await expect(page.getByRole('menuitem', { name: /^Open file/ })).toBeVisible();
        await expect(page.getByRole('menuitem', { name: /^Download as/ })).toBeVisible();
      });
      test('the empty editor says a file can be dropped, only where files can be opened', async ({ page }) => {
        await visit(page);
        if (editor === 'cm6') await expect(page.locator('.cm-placeholder')).toContainText('drop a .py file');
        else await expect(page.locator('#editing')).toHaveAttribute('placeholder', /drop a \.py file/);
        await visit(page, '&files=false');
        if (editor === 'cm6') await expect(page.locator('.cm-placeholder')).not.toContainText('drop');
        else await expect(page.locator('#editing')).not.toHaveAttribute('placeholder', /drop/);
      });
      test('files=false takes it away, and the menu items with it', async ({ page }) => {
        await visit(page, '&files=false');
        await expect(page.locator('#code-bar')).toBeHidden();
        await page.locator('#btn-edit-menu').click();
        await expect(page.getByRole('menuitem', { name: /^Open file/ })).toHaveCount(0);
        await expect(page.getByRole('menuitem', { name: /^Settings/ })).toBeVisible();
      });
      test('a pad that holds an answer box never has it, even with files=true', async ({ page }) => {
        await visit(page, '&sync=true&files=true');
        await expect(page.locator('#code-bar')).toBeHidden();
        await page.keyboard.press(`${await mod(page)}+o`); // (and the shortcut does nothing)
        await expect(page.locator('#file-confirm')).toBeHidden();
      });
      test('a pad in a frame has it only with files=true', async ({ page }) => {
        await visit(page, '&files=false');
        await page.evaluate((query) => {
          for (const suffix of ['', '&files=true']) {
            const frame = document.createElement('iframe');
            frame.src = `/?editor=${query}${suffix}`;
            frame.id = suffix ? 'with' : 'without';
            document.body.append(frame);
          }
        }, editor);
        await expect(page.frameLocator('#with').locator('#code-bar')).toBeVisible();
        await page.frameLocator('#without').locator('#btn-run').waitFor();
        await expect(page.frameLocator('#without').locator('#code-bar')).toBeHidden();
      });
    });

    test.describe('the name', () => {
      test('is a quiet untitled until pressed, then a box with the .py that will be added shown after what is typed', async ({ page }) => {
        await visit(page);
        await nameButton(page).click();
        const field = page.locator('.file-name-edit');
        await expect(field.locator('input')).toBeFocused();
        await expect(field.locator('input')).toHaveValue('');
        await expect(field.locator('.file-name-ghost')).toHaveText('.py'); // (nothing typed yet: untitled.py is what would be made)
        await page.keyboard.type('hello');
        await expect(field.locator('.file-name-ghost')).toHaveText('.py');
        await page.keyboard.type('.py');
        await expect(field.locator('.file-name-ghost')).toHaveText('');
        await page.keyboard.press('Enter');
        await expect(nameText(page)).toHaveText('hello.py');
        await expect(nameButton(page)).not.toHaveClass(/is-placeholder/);
        await expect(nameButton(page)).toBeFocused();
      });
      test('gets .py when it is left off, and keeps .txt', async ({ page }) => {
        await visit(page);
        await nameButton(page).click();
        await page.keyboard.type('game');
        await page.keyboard.press('Enter');
        await expect(nameText(page)).toHaveText('game.py');
        await nameButton(page).click();
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.type('notes.txt');
        await expect(page.locator('.file-name-ghost')).toHaveText('');
        await page.keyboard.press('Enter');
        await expect(nameText(page)).toHaveText('notes.txt');
        await expect(page.locator('#btn-download')).toHaveAttribute('aria-label', 'Download notes.txt');
      });
      test('Escape leaves it as it was, and emptying the box goes back to untitled', async ({ page }) => {
        await visit(page);
        await nameButton(page).click();
        await page.keyboard.type('zzz');
        await page.keyboard.press('Escape');
        await expect(nameText(page)).toHaveText('untitled');
        await nameButton(page).click();
        await page.keyboard.type('named');
        await page.keyboard.press('Enter');
        await nameButton(page).click();
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.press('Backspace');
        await page.keyboard.press('Enter');
        await expect(nameText(page)).toHaveText('untitled');
        await expect(nameButton(page)).toHaveClass(/is-placeholder/);
      });
    });

    test.describe('download', () => {
      test('with no name the first one asks for it, with untitled.py ready, and Enter accepts it', async ({ page }) => {
        await visit(page);
        await page.keyboard.type('print(7)');
        await expect(page.locator('#btn-download')).toHaveAttribute('title', /^Download \(asks for a name first\)/);
        await page.locator('#btn-download').click();
        await expect(page.locator('#file-name-dialog')).toBeVisible();
        await expect(page.locator('#file-name-title')).toHaveText('Download as');
        await expect(page.locator('#file-name-input')).toHaveValue('untitled.py');
        const saved = await downloaded(page, () => page.keyboard.press('Enter'));
        expect(saved).toEqual({ name: 'untitled.py', text: 'print(7)' });
        await expect(nameText(page)).toHaveText('untitled.py'); // (picked up as the file's name: no longer the quiet placeholder)
        await expect(nameButton(page)).not.toHaveClass(/is-placeholder/);
        await expect(page.locator('#btn-download')).toHaveAttribute('aria-label', 'Download untitled.py');
      });
      test('a name typed in that box is the name, with .py added, and the next download asks nothing', async ({ page }) => {
        await visit(page);
        await page.keyboard.type('x = 1');
        await page.keyboard.press(`${await mod(page)}+s`);
        await page.locator('#file-name-input').fill('my game');
        const saved = await downloaded(page, () => page.keyboard.press('Enter'));
        expect(saved.name).toBe('my game.py');
        await expect(nameText(page)).toHaveText('my game.py');
        const again = await downloaded(page, () => page.locator('#btn-download').click());
        expect(again.name).toBe('my game.py');
        await expect(page.locator('#file-name-dialog')).toBeHidden();
      });
      test('Escape in that box downloads nothing and leaves the name unset', async ({ page }) => {
        await visit(page);
        await page.keyboard.type('x = 1');
        await page.locator('#btn-download').click();
        await page.keyboard.press('Escape');
        await expect(page.locator('#file-name-dialog')).toBeHidden();
        await expect(nameText(page)).toHaveText('untitled');
        await expect(nameButton(page)).toHaveClass(/is-placeholder/);
      });
      test('with a name it is that name, and Ctrl+S and Cmd+S do the same', async ({ page }) => {
        await visit(page);
        await page.keyboard.type('x = 1');
        await nameButton(page).click();
        await page.keyboard.type('my game');
        await page.keyboard.press('Enter');
        const saved = await downloaded(page, () => page.locator('#btn-download').click());
        expect(saved).toEqual({ name: 'my game.py', text: 'x = 1' });
        const again = await downloaded(page, async () => page.keyboard.press(`${await mod(page)}+s`));
        expect(again.name).toBe('my game.py');
      });
      test('Download as asks for a name first, from the menu and from Shift+Ctrl+S, and the name sticks', async ({ page }) => {
        await visit(page);
        await page.keyboard.type('x = 1');
        await page.locator('#btn-edit-menu').click();
        await page.getByRole('menuitem', { name: /^Download as/ }).click();
        await expect(page.locator('#file-name-dialog')).toBeVisible();
        await expect(page.locator('#file-name-input')).toHaveValue('untitled.py');
        await page.locator('#file-name-input').fill('copy');
        const saved = await downloaded(page, () => page.keyboard.press('Enter'));
        expect(saved.name).toBe('copy.py');
        await expect(nameText(page)).toHaveText('copy.py');
        await box(page).click();
        await page.keyboard.press(`${await mod(page)}+Shift+s`);
        await expect(page.locator('#file-name-input')).toHaveValue('copy.py');
      });
      test('cancelling the name downloads nothing and leaves the name alone', async ({ page }) => {
        await visit(page);
        await page.keyboard.type('x = 1');
        await page.keyboard.press(`${await mod(page)}+Shift+s`);
        await page.keyboard.press('Escape');
        await expect(page.locator('#file-name-dialog')).toBeHidden();
        await expect(nameText(page)).toHaveText('untitled');
      });
    });

    test.describe('opening', () => {
      test('from the menu puts the file in the editor under its name', async ({ page }) => {
        await visit(page);
        await openViaMenu(page);
        await expect.poll(() => code(page)).toBe('print("hello")');
        await expect(nameText(page)).toHaveText('hello.py');
        await expect(nameButton(page)).not.toHaveClass(/is-placeholder/);
        await expect(page).toHaveTitle(/^hello\.py - /);
        await expect(page.locator('#btn-download')).toHaveAttribute('aria-label', 'Download hello.py');
      });
      test('Ctrl+O and Cmd+O do the same', async ({ page }) => {
        await visit(page);
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), (async () => page.keyboard.press(`${await mod(page)}+o`))()]);
        await chooser.setFiles(FILE);
        await expect(nameText(page)).toHaveText('hello.py');
      });
      test('takes the line ends of a Windows file as \\n', async ({ page }) => {
        await visit(page);
        await openViaMenu(page, { name: 'win.py', mimeType: 'text/plain', buffer: Buffer.from('a = 1\r\nb = 2\r\n') });
        await expect.poll(() => code(page)).toBe('a = 1\nb = 2');
      });
      test('refuses a file that is not .py or .txt, and leaves the code alone', async ({ page }) => {
        await visit(page);
        await openViaMenu(page);
        await openViaMenu(page, { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('abc') });
        await expect(page.locator('#edit-notice-text')).toContainText('.py and .txt');
        expect(await code(page)).toBe('print("hello")');
        await expect(nameText(page)).toHaveText('hello.py');
      });
    });

    test.describe('replacing code', () => {
      test('code that has changed since it was opened asks first: Cancel and Escape keep it, Replace goes on', async ({ page }) => {
        await visit(page);
        await openViaMenu(page);
        await expect(page.locator('#file-confirm')).toBeHidden(); // (as it was opened: nothing to lose)
        await box(page).click();
        await page.keyboard.press('ControlOrMeta+End');
        await page.keyboard.type('more');

        await page.locator('#btn-edit-menu').click();
        await page.getByRole('menuitem', { name: /^Open file/ }).click();
        await expect(page.locator('#file-confirm')).toBeVisible();
        await expect(page.locator('#file-confirm-title')).toHaveText('Replace the code?');
        await confirmButton(page, 'Cancel').click();
        await expect(page.locator('#file-confirm')).toBeHidden();
        expect(await code(page)).toContain('more');

        await page.locator('#btn-edit-menu').click();
        await page.getByRole('menuitem', { name: /^Open file/ }).click();
        await page.keyboard.press('Escape');
        await expect(page.locator('#file-confirm')).toBeHidden();
        expect(await code(page)).toContain('more');

        const [chooser] = await Promise.all([
          page.waitForEvent('filechooser'),
          (async () => { await page.locator('#btn-edit-menu').click(); await page.getByRole('menuitem', { name: /^Open file/ }).click(); await confirmButton(page, 'Replace').click(); })(),
        ]);
        await chooser.setFiles({ name: 'other.py', mimeType: 'text/plain', buffer: Buffer.from('y = 2\n') });
        await expect(nameText(page)).toHaveText('other.py');
        await expect.poll(() => code(page)).toBe('y = 2');
      });
      test('Download first downloads the code under its name, and then goes on', async ({ page }) => {
        await visit(page);
        await page.keyboard.type('keep me');
        await nameButton(page).click();
        await page.keyboard.type('mine');
        await page.keyboard.press('Enter');
        const chooserAfter = page.waitForEvent('filechooser');
        const saved = await downloaded(page, async () => {
          await page.locator('#btn-edit-menu').click();
          await page.getByRole('menuitem', { name: /^Open file/ }).click();
          await confirmButton(page, 'Download first').click();
        });
        expect(saved).toEqual({ name: 'mine.py', text: 'keep me' });
        await (await chooserAfter).setFiles(FILE);
        await expect(nameText(page)).toHaveText('hello.py');
      });
      test('Download first with no name asks for one too, and cancelling it stops the replace', async ({ page }) => {
        await visit(page);
        await page.keyboard.type('keep me');
        await page.locator('#btn-edit-menu').click();
        await page.getByRole('menuitem', { name: /^Open file/ }).click();
        await confirmButton(page, 'Download first').click();
        await expect(page.locator('#file-name-dialog')).toBeVisible();
        await page.keyboard.press('Escape'); // (no name, so no download, and the code is not replaced)
        await expect(page.locator('#file-name-dialog')).toBeHidden();
        expect(await code(page)).toBe('keep me');
        await page.locator('#btn-edit-menu').click();
        await page.getByRole('menuitem', { name: /^Open file/ }).click();
        await confirmButton(page, 'Download first').click();
        const chooserAfter = page.waitForEvent('filechooser');
        const saved = await downloaded(page, () => page.keyboard.press('Enter'));
        expect(saved).toEqual({ name: 'untitled.py', text: 'keep me' });
        await (await chooserAfter).setFiles(FILE);
        await expect(nameText(page)).toHaveText('hello.py');
      });
      test('after a download the code counts as kept, so the next open does not ask', async ({ page }) => {
        await visit(page);
        await page.keyboard.type('x = 1');
        await page.locator('#btn-download').click();
        await downloaded(page, () => page.keyboard.press('Enter'));
        await openViaMenu(page);
        await expect(page.locator('#file-confirm')).toBeHidden();
        await expect(nameText(page)).toHaveText('hello.py');
      });
      test('an empty pad opens a file without asking', async ({ page }) => {
        await visit(page);
        await openViaMenu(page);
        await expect(page.locator('#file-confirm')).toBeHidden();
      });
      test('Reset all asks first, and then clears the code, the output and the name', async ({ page }) => {
        await visit(page);
        await page.keyboard.type('print("hi")');
        await nameButton(page).click();
        await page.keyboard.type('mine');
        await page.keyboard.press('Enter');
        await page.getByRole('button', { name: /Run/ }).first().click();
        await expect(page.locator('#output')).toContainText('hi');
        await page.locator('#btn-edit-menu').click();
        await page.getByRole('menuitem', { name: /^Reset all/ }).click();
        await expect(page.locator('#reset-dialog')).toBeVisible();
        await expect(page.locator('#reset-title')).toHaveText('Reset everything?');
        await page.locator('#reset-dialog').getByRole('button', { name: 'Reset all' }).click();
        await expect.poll(() => code(page)).toBe('');
        await expect(page.locator('#output')).not.toContainText('hi');
        await expect(nameText(page)).toHaveText('untitled');
      });
      test('Reset all does nothing when cancelled, with Cancel or Escape', async ({ page }) => {
        await visit(page);
        await page.keyboard.type('keep me');
        for (const how of ['button', 'escape']) {
          await page.locator('#btn-edit-menu').click();
          await page.getByRole('menuitem', { name: /^Reset all/ }).click();
          if (how === 'button') await page.locator('#reset-dialog .dialog-buttons').getByRole('button', { name: 'Cancel' }).click();
          else await page.keyboard.press('Escape');
          await expect(page.locator('#reset-dialog')).toBeHidden();
          expect(await code(page)).toBe('keep me');
        }
      });
      test('Reset all with Download first saves the code under a name, and then clears everything', async ({ page }) => {
        await visit(page);
        await page.keyboard.type('x = 9');
        await page.locator('#btn-edit-menu').click();
        await page.getByRole('menuitem', { name: /^Reset all/ }).click();
        await page.locator('#reset-dialog').getByRole('button', { name: 'Download first' }).click();
        await expect(page.locator('#file-name-dialog')).toBeVisible(); // (no name yet: it asks)
        const saved = await downloaded(page, () => page.keyboard.press('Enter'));
        expect(saved).toEqual({ name: 'untitled.py', text: 'x = 9' });
        await expect.poll(() => code(page)).toBe('');
        await expect(nameText(page)).toHaveText('untitled');
      });
      test('New file asks first when the code has changed, and then empties the pad and the name', async ({ page }) => {
        await visit(page);
        await page.keyboard.type('x = 1');
        await nameButton(page).click();
        await page.keyboard.type('mine');
        await page.keyboard.press('Enter');
        await page.locator('#btn-edit-menu').click();
        await page.getByRole('menuitem', { name: /^New file/ }).click();
        await confirmButton(page, 'Replace').click();
        await expect.poll(() => code(page)).toBe('');
        await expect(nameText(page)).toHaveText('untitled');
      });
    });

    test.describe('a file dropped on the page', () => {
      test('shows the drop message while it is over the page, and opens when dropped', async ({ page }) => {
        await visit(page);
        await box(page).evaluate((el) => {
          const transfer = new DataTransfer();
          transfer.items.add(new File(['x'], 'a.py'));
          el.dispatchEvent(new DragEvent('dragenter', { dataTransfer: transfer, bubbles: true, cancelable: true }));
        });
        await expect(page.locator('#drop-overlay')).toBeVisible();
        await drop(page, { name: 'dropped.py', text: 'print(5)\n' });
        await expect(page.locator('#drop-overlay')).toBeHidden();
        await expect(nameText(page)).toHaveText('dropped.py');
        await expect.poll(() => code(page)).toBe('print(5)');
      });
      test('the text goes in once, not at the pointer as well (CodeMirror would do that on its own), and changed code asks first', async ({ page }) => {
        await visit(page);
        await page.keyboard.type('keep');
        await drop(page, { name: 'dropped.py', text: 'new\n' });
        await expect(page.locator('#file-confirm')).toBeVisible();
        await confirmButton(page, 'Replace').click();
        await expect.poll(() => code(page)).toBe('new');
      });
      test('is refused if it is not a .py or .txt file', async ({ page }) => {
        await visit(page);
        await drop(page, { name: 'run.js', text: 'alert(1)' });
        await expect(page.locator('#edit-notice-text')).toContainText('.py and .txt');
        await expect(nameText(page)).toHaveText('untitled');
      });
      test('opens the first of several, and says so', async ({ page }) => {
        await visit(page);
        await drop(page, { name: 'one.py', text: '1' }, { name: 'two.py', text: '2' });
        await expect(nameText(page)).toHaveText('one.py');
        await expect(page.locator('#edit-notice-text')).toContainText('one at a time');
      });
    });
  });
}
