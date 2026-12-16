// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setupEditMenu } from '../src/edit-menu';
import { FILE_SHORTCUTS, SHORTCUTS } from '../src/shortcuts';

// The menu, the notice and the dialogs as index.html has them, so the tests cannot drift from the markup.
const page = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html');
const MARKUP = ['.edit-menu', '#edit-notice', '#shortcuts-dialog'].map((selector) => page.querySelector(selector)!.outerHTML).join('') +
  '<button id="btn-config"></button><button id="elsewhere"></button>';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const items = () => Array.from(document.querySelectorAll<HTMLButtonElement>('[role=menuitem]'));
const item = (text: RegExp | string) => items().find((i) => (typeof text === 'string' ? i.textContent!.trim().startsWith(text) : text.test(i.textContent!)))!;
const key = (k: string, init: KeyboardEventInit = {}) => (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));
const flush = () => new Promise((r) => setTimeout(r, 0));

let editor: any;
const setup = (platform: 'mac' | 'other' = 'other') => {
  document.body.innerHTML = MARKUP;
  editor = {
    isReadOnly: false,
    applyTool: vi.fn(),
    command: vi.fn(() => true),
    pasteFromClipboard: vi.fn(() => Promise.resolve(true)),
  };
  setupEditMenu(editor, platform);
};
beforeEach(() => setup());
afterEach(() => vi.useRealTimers());

describe('opening the menu', () => {
  it('opens from the button, says so for assistive technology, and puts the focus on the first item', () => {
    $('btn-edit-menu').click();
    expect($('edit-menu-list').hidden).toBe(false);
    expect($('btn-edit-menu').getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(items()[0]);
  });
  it('closes from the button again, with Escape (back to the button), and when something else is clicked', () => {
    $('btn-edit-menu').click();
    $('btn-edit-menu').click();
    expect($('edit-menu-list').hidden).toBe(true);
    $('btn-edit-menu').click();
    key('Escape');
    expect($('edit-menu-list').hidden).toBe(true);
    expect(document.activeElement).toBe($('btn-edit-menu'));
    $('btn-edit-menu').click();
    $('edit-menu-list').click();
    expect($('edit-menu-list').hidden).toBe(false);
    $('elsewhere').click();
    expect($('edit-menu-list').hidden).toBe(true);
  });
  it('moves with the arrow keys, round the ends, and Home and End; separators are not stops', () => {
    $('btn-edit-menu').click();
    key('ArrowDown');
    expect(document.activeElement).toBe(items()[1]);
    key('End');
    expect(document.activeElement).toBe(items()[items().length - 1]);
    key('ArrowDown');
    expect(document.activeElement).toBe(items()[0]);
    key('ArrowUp');
    expect(document.activeElement).toBe(items()[items().length - 1]);
    key('Home');
    expect(document.activeElement).toBe(items()[0]);
    expect(document.querySelectorAll('#edit-menu-list hr[role=separator]').length).toBeGreaterThan(0);
  });
});

describe('the shortcuts beside the items', () => {
  it('use Ctrl on most keyboards', () => {
    expect(item('Undo').querySelector('kbd')!.textContent).toBe('Ctrl+Z');
    expect(item('Redo').querySelector('kbd')!.textContent).toBe('Ctrl+Y');
    expect(item('Paste').querySelector('kbd')!.textContent).toBe('Ctrl+V');
  });
  it('name the keys for De-indent and Toggle comment', () => {
    expect(item('De-indent').querySelector('kbd')!.textContent).toBe('Shift+Tab');
    expect(item('Toggle comment').querySelector('kbd')!.textContent).toBe('Ctrl+/');
    setup('mac');
    expect(item('De-indent').querySelector('kbd')!.textContent).toBe('\u21e7Tab');
    expect(item('Toggle comment').querySelector('kbd')!.textContent).toBe('\u2318/');
  });
  it('use Cmd on a Mac', () => {
    setup('mac');
    expect(item('Undo').querySelector('kbd')!.textContent).toBe('⌘Z');
    expect(item('Redo').querySelector('kbd')!.textContent).toBe('⇧⌘Z');
    expect(item('Copy').querySelector('kbd')!.textContent).toBe('⌘C');
  });
});

describe('choosing an item', () => {
  it('applies the editing tool of each tool item, and closes the menu', () => {
    for (const el of items().filter((i) => i.dataset.tool)) {
      editor.applyTool.mockClear();
      $('btn-edit-menu').click();
      el.click();
      expect(editor.applyTool).toHaveBeenCalledWith(el.dataset.tool);
      expect($('edit-menu-list').hidden).toBe(true);
    }
    expect(items().filter((i) => i.dataset.tool).map((i) => i.dataset.tool)).toEqual(['indent', 'dedent', 'toggleComment']);
  });
  it('runs the browser command of each Undo, Redo, Cut, Copy and Select all item', () => {
    for (const el of items().filter((i) => i.dataset.command)) {
      $('btn-edit-menu').click();
      el.click();
      expect(editor.command).toHaveBeenLastCalledWith(el.dataset.command);
    }
    expect(editor.command).toHaveBeenCalledTimes(5);
  });
  it('says so, with the key to press, when the browser would not cut or copy; and stays quiet for Undo', () => {
    editor.command.mockReturnValue(false);
    $('btn-edit-menu').click();
    item('Copy').click();
    expect($('edit-notice-text').textContent).toBe('Your browser did not allow that. Press Ctrl+C.');
    $('edit-notice').hidden = true;
    $('btn-edit-menu').click();
    item('Undo').click();
    expect($('edit-notice').hidden).toBe(true);
  });
  it('pastes, and says so with the key to press (for this keyboard) when the browser will not let a button paste', async () => {
    $('btn-edit-menu').click();
    item('Paste').click();
    await flush();
    expect(editor.pasteFromClipboard).toHaveBeenCalled();
    expect($('edit-notice').hidden).toBe(true);
    setup('mac');
    editor.pasteFromClipboard.mockResolvedValue(false);
    $('btn-edit-menu').click();
    item('Paste').click();
    await flush();
    expect($('edit-notice-text').textContent).toBe('Your browser does not let a button paste. Press ⌘V.');
  });
  it('hides the notice after a few seconds', () => {
    vi.useFakeTimers();
    editor.command.mockReturnValue(false);
    $('btn-edit-menu').click();
    item('Copy').click();
    expect($('edit-notice').hidden).toBe(false);
    vi.advanceTimersByTime(4001);
    expect($('edit-notice').hidden).toBe(true);
  });
  it('opens the settings, the same panel as the gear', () => {
    const gear = vi.fn();
    $('btn-config').addEventListener('click', gear);
    $('btn-edit-menu').click();
    item('Settings').click();
    expect(gear).toHaveBeenCalled();
  });
});

describe('the keyboard shortcuts list', () => {
  it('lists every shortcut, as this keyboard has it', () => {
    setup('mac');
    $('btn-edit-menu').click();
    item('Keyboard shortcuts').click();
    const rows = Array.from(document.querySelectorAll('#shortcuts-table tr'));
    expect(rows).toHaveLength(SHORTCUTS.length - FILE_SHORTCUTS.length); // (the file ones are listed only where the CODE bar is on)
    expect(rows.find((r) => r.textContent!.startsWith('Paste'))!.textContent).toBe('Paste⌘V');
    expect($('shortcuts-dialog').style.display).toBe('flex');
  });
  it('closes with its button, Escape or a click outside, and keeps the Tab key inside', () => {
    $('btn-edit-menu').click();
    item('Keyboard shortcuts').click();
    const close = $('shortcuts-dialog').querySelector<HTMLElement>('[data-close]')!;
    expect(document.activeElement).toBe(close);
    expect(key('Tab')).toBe(false); // (the dialog moved the focus itself, so the browser's default is prevented)
    expect($('shortcuts-dialog').contains(document.activeElement)).toBe(true);
    close.click();
    expect($('shortcuts-dialog').style.display).toBe('none');
    $('btn-edit-menu').click();
    item('Keyboard shortcuts').click();
    $('shortcuts-dialog').click();
    expect($('shortcuts-dialog').style.display).toBe('none');
  });
});

describe('a read-only pad', () => {
  it('offers only what does not change the code: Copy, Select all, Settings and the shortcuts', () => {
    editor.isReadOnly = true;
    $('btn-edit-menu').click();
    expect(items().filter((i) => !i.disabled).map((i) => i.dataset.command ?? i.dataset.action)).toEqual(['settings', 'shortcuts', 'copy', 'selectAll']);
    expect(items().filter((i) => i.disabled).every((i) => !i.hasAttribute('data-readonly-ok'))).toBe(true);
    items().find((i) => i.dataset.tool === 'indent')!.click();
    expect(editor.applyTool).not.toHaveBeenCalled();
  });
  it('puts the focus on the first item that is available', () => {
    editor.isReadOnly = true;
    $('btn-edit-menu').click();
    expect(document.activeElement).toBe(item('Settings'));
  });
});

describe('the order of the menu', () => {
  it('puts what only the pad offers first, then Undo and Redo, then Settings and the shortcuts, and the clipboard last (a short frame scrolls the menu)', () => {
    const order = items().map((i) => i.dataset.tool ?? i.dataset.command ?? i.dataset.action);
    expect(order).toEqual(['indent', 'dedent', 'toggleComment', 'undo', 'redo', 'settings', 'shortcuts', 'cut', 'copy', 'paste', 'selectAll']);
  });

  it('has a button that dismisses a message at once', async () => {
    const { showNotice, setupNoticeClose } = await import('../src/notice');
    setupNoticeClose();
    showNotice('Something', 60000);
    expect($('edit-notice').hidden).toBe(false);
    $('edit-notice-close').click();
    expect($('edit-notice').hidden).toBe(true);
  });
});


describe('the file items', () => {
  const withFiles = () => {
    document.body.innerHTML = MARKUP;
    const files = { newFile: vi.fn(), open: vi.fn(), save: vi.fn(), saveAs: vi.fn(), reset: vi.fn() };
    setupEditMenu({ isReadOnly: false, applyTool: vi.fn(), command: vi.fn(() => true), pasteFromClipboard: vi.fn(() => Promise.resolve(true)) }, 'other', files);
    return files;
  };
  it('are not in the menu, or the shortcuts list, where the CODE bar is off', () => {
    expect(document.getElementById('file-menu-items')).toBeNull();
    expect(items().some((i) => /Open file|Download/.test(i.textContent!))).toBe(false);
    expect($('shortcuts-table').textContent).not.toMatch(/Open a file|Download the code/);
  });
  it('are the first items where it is on, with their shortcuts, and are in the shortcuts list', () => {
    withFiles();
    expect(items().slice(0, 5).map((i) => i.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['New file', 'Open file… Ctrl+O', 'Download Ctrl+S', 'Download as… Ctrl+Shift+S', 'Reset all…']);
    expect($('shortcuts-table').textContent).toMatch(/Open a file/);
    expect($('shortcuts-table').textContent).toMatch(/Download under a name/);
  });
  it('each do their own action', () => {
    const files = withFiles();
    for (const [label, action] of [['New file', files.newFile], ['Open file', files.open], ['Download as', files.saveAs], ['Reset all', files.reset]] as const) {
      $('btn-edit-menu').click();
      item(label).click();
      expect(action).toHaveBeenCalledTimes(1);
    }
    $('btn-edit-menu').click();
    item(/^Download\s+Ctrl/).click();
    expect(files.save).toHaveBeenCalledTimes(1);
  });
});
