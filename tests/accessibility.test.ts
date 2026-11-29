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
    expect(described?.textContent).toMatch(/Escape then Tab/);
  });

  it('every iframe the embed scripts create gets a title', () => {
    for (const file of ['pycopad-mdl-quiz.js', 'pycopad.js', 'lms-toggle-plugin.js']) {
      const src = read('../public/' + file);
      const at = src.indexOf("createElement('iframe')");
      expect(at, file).toBeGreaterThan(-1);
      expect(src.slice(at, at + 220), file).toContain("setAttribute('title'");
    }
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
    expect(menuItems.filter((i) => i.dataset.tool).map((i) => i.dataset.tool)).toEqual(['indent', 'dedent', 'comment', 'uncomment', 'duplicate', 'moveUp', 'moveDown', 'delete']);
    expect(menuItems.filter((i) => i.dataset.command).map((i) => i.dataset.command)).toEqual(['undo', 'redo', 'cut', 'copy', 'selectAll']);
    expect(menuItems.filter((i) => i.dataset.action).map((i) => i.dataset.action)).toEqual(['paste', 'fix', 'tidy', 'goto', 'settings', 'shortcuts']);
    for (const item of menuItems) expect(item.getAttribute('type'), item.textContent!).toBe('button');
    for (const separator of list.querySelectorAll('hr')) expect(separator.getAttribute('role')).toBe('separator');
    expect(button.compareDocumentPosition(html.querySelector('.pyco-logo')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // before the logo
  });
  it('the dialogs the menu opens are named modal dialogs with a close button, and the notice is a status', () => {
    const html = new DOMParser().parseFromString(read('../index.html'), 'text/html');
    for (const id of ['goto-dialog', 'shortcuts-dialog']) {
      const overlay = html.getElementById(id)!;
      const dialog = overlay.querySelector('[role=dialog]')!;
      expect(dialog.getAttribute('aria-modal'), id).toBe('true');
      expect(html.getElementById(dialog.getAttribute('aria-labelledby')!), id).toBeTruthy();
      expect(overlay.querySelector('[data-close]')!.getAttribute('aria-label'), id).toBeTruthy();
    }
    expect(html.getElementById('edit-notice')!.getAttribute('role')).toBe('status');
    expect(html.querySelector('label[for=goto-line]')).toBeTruthy();
  });
  it('the plain editor setting is a labelled checkbox in Settings', () => {
    const html = new DOMParser().parseFromString(read('../index.html'), 'text/html');
    const box = html.getElementById('plain-editor') as HTMLInputElement;
    expect(box.type).toBe('checkbox');
    expect(html.querySelector('label[for=plain-editor]')?.textContent).toMatch(/Plain editor/);
    expect(html.getElementById('settings-modal')!.contains(box)).toBe(true);
  });
});

