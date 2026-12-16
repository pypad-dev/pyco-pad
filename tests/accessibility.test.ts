// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('accessible names', () => {
  const doc = new DOMParser().parseFromString(read('../index.html'), 'text/html');

  it('the code box has a name and a description that exists', () => {
    const ta = doc.getElementById('editing')!;
    expect(ta.getAttribute('aria-label')).toBeTruthy();
    const described = doc.getElementById(ta.getAttribute('aria-describedby')!);
    expect(described?.textContent).toMatch(/Escape, then Tab or Shift\+Tab/);
  });

  it('every iframe the embed scripts create gets a title', () => {
    for (const file of ['shared.ts', 'quiz.ts', 'pycopad.ts', 'toggle-plugin.ts']) {
      const src = read('../src/host/' + file);
      const found = [...src.matchAll(/createElement\('iframe'\)/g)];
      for (const match of found) expect(src.slice(match.index, match.index! + 260), file).toContain("setAttribute('title'");
    }
    expect(read('../src/host/shared.ts')).toContain("createElement('iframe')"); // (the frame every pad gets is made in one place)
  });

  it('the code and notes boxes are left alone by the browser: no form restore, autocorrect, smart quotes or page translation', () => {
    const html = new DOMParser().parseFromString(read('../index.html'), 'text/html');
    for (const id of ['editing', 'notes']) {
      const box = html.getElementById(id)!;
      for (const [name, value] of [['autocomplete', 'off'], ['autocorrect', 'off'], ['autocapitalize', 'off'], ['spellcheck', 'false'], ['translate', 'no']]) expect(box.getAttribute(name), `${id} ${name}`).toBe(value);
    }
    expect(html.getElementById('highlighting')!.getAttribute('translate')).toBe('no');
  });

  it('the edit tools button is a named menu button with its tools as menu items, hidden until opened, and the settings and shortcuts reachable from it', () => {
    const html = new DOMParser().parseFromString(read('../index.html'), 'text/html');
    const button = html.getElementById('btn-edit-menu')!;
    expect(button.getAttribute('aria-label')).toBeTruthy();
    expect(button.getAttribute('aria-haspopup')).toBe('menu');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.getAttribute('aria-controls')).toBe('edit-menu-list');
    const list = html.getElementById('edit-menu-list')!;
    expect(list.getAttribute('role')).toBe('menu');
    expect(list.hasAttribute('hidden')).toBe(true);
    const menuItems = [...list.querySelectorAll('[role=menuitem]')] as HTMLElement[];
    expect(menuItems.filter((i) => i.dataset.tool).map((i) => i.dataset.tool)).toEqual(['indent', 'dedent', 'toggleComment']);
    expect(menuItems.filter((i) => i.dataset.command).map((i) => i.dataset.command)).toEqual(['undo', 'redo', 'cut', 'copy', 'selectAll']);
    expect(menuItems.filter((i) => i.dataset.action).map((i) => i.dataset.action)).toEqual(['new', 'open', 'save', 'saveAs', 'reset', 'settings', 'shortcuts', 'paste']); // (the first five are the file items, which are taken out where the CODE bar is off)
    for (const item of menuItems) expect(item.getAttribute('type'), item.textContent!).toBe('button');
    for (const separator of list.querySelectorAll('hr')) expect(separator.getAttribute('role')).toBe('separator');
    expect(button.compareDocumentPosition(html.querySelector('.pyco-logo')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // before the logo
  });
  it('the shortcuts list the menu opens is a named modal dialog with a close button, and the notice is a status', () => {
    const html = new DOMParser().parseFromString(read('../index.html'), 'text/html');
    for (const id of ['shortcuts-dialog']) {
      const overlay = html.getElementById(id)!;
      const dialog = overlay.querySelector('[role=dialog]')!;
      expect(dialog.getAttribute('aria-modal'), id).toBe('true');
      expect(html.getElementById(dialog.getAttribute('aria-labelledby')!), id).toBeTruthy();
      expect(overlay.querySelector('[data-close]')!.getAttribute('aria-label'), id).toBeTruthy();
    }
    expect(html.getElementById('edit-notice-text')!.getAttribute('role')).toBe('status');
  });
  it('the plain editor setting is a checkbox in Settings, labelled "Disable syntax highlighting"', () => {
    const html = new DOMParser().parseFromString(read('../index.html'), 'text/html');
    const box = html.getElementById('plain-editor') as HTMLInputElement;
    expect(box.type).toBe('checkbox');
    expect(box.closest('label')?.textContent).toMatch(/Disable syntax highlighting/);
    expect(html.getElementById('settings-modal')!.contains(box)).toBe(true);
  });
  it('Settings is compact: theme and font size share a row, each checkbox has a line to itself, and the version shares its line with the saved history button (hidden until offered)', () => {
    const html = new DOMParser().parseFromString(read('../index.html'), 'text/html');
    const rows = [...html.querySelectorAll('#settings-modal .setting-row')];
    expect(rows).toHaveLength(4);
    expect(rows[0].contains(html.getElementById('theme-select'))).toBe(true);
    expect(rows[0].contains(html.getElementById('btn-font-inc'))).toBe(true);
    expect(rows[0].contains(html.getElementById('btn-font-dec'))).toBe(true);
    expect(rows[1].contains(html.getElementById('plain-editor'))).toBe(true);
    expect(rows[2].contains(html.getElementById('share-look'))).toBe(true);
    const history = html.getElementById('history-open') as HTMLButtonElement;
    expect(history.type).toBe('button');
    expect(history.textContent).toBe('See saved history');
    expect(history.hasAttribute('hidden')).toBe(true);
    expect(rows[3].contains(history)).toBe(true);
    expect(rows[3].textContent).toMatch(/Version:/);
    expect(html.getElementById('history-setting')).toBeNull(); // (it is a button now, not a setting kept between page loads)
  });
  it('the theme has a label that goes with it, and the font size buttons are named', () => {
    const html = new DOMParser().parseFromString(read('../index.html'), 'text/html');
    expect(html.querySelector('label[for=theme-select]')?.textContent).toBe('Theme:');
    expect(html.getElementById('btn-font-dec')!.getAttribute('aria-label')).toBeTruthy();
    expect(html.getElementById('btn-font-inc')!.getAttribute('aria-label')).toBeTruthy();
    expect(html.getElementById('btn-font-inc')!.closest('[role=group]')?.getAttribute('aria-labelledby')).toBe('font-size-label');
  });
});
