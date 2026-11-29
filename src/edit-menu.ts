import type { Tool } from './edit-tools';
import { SHORTCUTS, platformOf, shortcutLabel, type Platform } from './shortcuts';

interface MenuEditor {
  readonly isReadOnly: boolean;
  applyTool(tool: Tool): void;
  command(name: 'cut' | 'copy' | 'undo' | 'redo' | 'selectAll'): boolean;
  pasteFromClipboard(): Promise<boolean>;
  fixSpecialCharacters(): number;
  tidyWhitespace(): number;
  goToLine(n: number): number | null;
}

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const FOCUSABLE = 'button:not(:disabled), input, select, textarea, a[href]';
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A small modal dialog: opens over the page, keeps the Tab key inside it, closes with Escape, its close button or a click outside, and gives the focus back. */
function makeDialog(overlay: HTMLElement, firstFocus: () => HTMLElement, returnTo: () => HTMLElement) {
  const close = (giveFocusBack = true) => {
    overlay.style.display = 'none';
    if (giveFocusBack) returnTo().focus();
  };
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => close()));
  overlay.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') {
      const inside = Array.from(overlay.querySelectorAll<HTMLElement>(FOCUSABLE));
      const at = inside.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (at <= 0 ? inside.length - 1 : at - 1) : (at === inside.length - 1 ? 0 : at + 1);
      e.preventDefault();
      inside[next]?.focus();
    }
  });
  return {
    open: () => { overlay.style.display = 'flex'; firstFocus().focus(); },
    close,
  };
}

// The hamburger menu in the toolbar: the editing aids for the code (edit-tools.ts, docs/EDITOR.md), and a way to the settings and the shortcuts.
// A menu button as assistive technology expects: it opens with Enter, Space or a click, the arrow keys move, Escape closes and returns to the button.
// It does not replace the browser's right-click menu, where students look for Cut, Copy and Paste.
export function setupEditMenu(editor: MenuEditor, platform: Platform = platformOf()) {
  const button = $('btn-edit-menu');
  const list = $('edit-menu-list');
  const notice = $('edit-notice');
  const items = () => Array.from(list.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));

  // the shortcut beside each item, as this keyboard has it (Cmd on a Mac, Ctrl elsewhere)
  list.querySelectorAll<HTMLElement>('[data-shortcut]').forEach((kbd) => { kbd.textContent = shortcutLabel(kbd.dataset.shortcut!, platform); });

  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  const notify = (text: string) => {
    notice.textContent = text;
    notice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice.hidden = true; }, 4000);
  };

  // Go to line
  const gotoLine = $('goto-line') as HTMLInputElement;
  const gotoError = $('goto-error');
  const gotoDialog = makeDialog($('goto-dialog'), () => gotoLine, () => button);
  $('goto-dialog').querySelector('form')!.addEventListener('submit', (e) => {
    e.preventDefault();
    if (editor.goToLine(Number(gotoLine.value)) === null) {
      gotoError.textContent = 'Enter a line number, 1 or more.';
      gotoError.hidden = false;
      gotoLine.focus();
    } else {
      gotoDialog.close(false); // (the editor has the focus, on the line)
    }
  });

  // Keyboard shortcuts
  const shortcutsBody = ($('shortcuts-table') as HTMLTableElement).tBodies[0];
  for (const shortcut of SHORTCUTS) {
    const row = shortcutsBody.insertRow();
    row.insertCell().textContent = shortcut.name;
    const keys = document.createElement('kbd');
    keys.textContent = shortcut[platform];
    row.insertCell().append(keys);
  }
  const shortcutsDialog = makeDialog($('shortcuts-dialog'), () => $('shortcuts-dialog').querySelector<HTMLElement>('[data-close]')!, () => button);

  const close = (backToButton: boolean) => {
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (backToButton) button.focus();
  };
  const open = () => {
    items().forEach((item) => { item.disabled = editor.isReadOnly && !item.hasAttribute('data-readonly-ok'); }); // nothing to edit while the pad is read-only
    list.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    items().find((item) => !item.disabled)?.focus();
  };

  async function choose(item: HTMLButtonElement) {
    const { tool, command, action } = item.dataset;
    if (tool) { editor.applyTool(tool as Tool); return; } // (it puts the focus back in the editor, with the selection)
    if (command) {
      const done = editor.command(command as 'cut' | 'copy' | 'undo' | 'redo' | 'selectAll');
      if (!done && (command === 'cut' || command === 'copy')) notify(`Your browser did not allow that. Press ${shortcutLabel(command, platform)}.`);
      return;
    }
    switch (action) {
      case 'paste':
        if (!(await editor.pasteFromClipboard())) notify(`Your browser does not let a button paste. Press ${shortcutLabel('paste', platform)}.`);
        break;
      case 'fix': { const n = editor.fixSpecialCharacters(); notify(n ? `Fixed ${plural(n, 'character')}.` : 'No special characters to fix.'); break; }
      case 'tidy': { const n = editor.tidyWhitespace(); notify(n ? `Tidied ${plural(n, 'line')}.` : 'Nothing to tidy.'); break; }
      case 'goto': gotoLine.value = ''; gotoError.hidden = true; gotoDialog.open(); break;
      case 'settings': $('btn-config').click(); break;
      case 'shortcuts': shortcutsDialog.open(); break;
    }
  }

  button.addEventListener('click', () => (list.hidden ? open() : close(true)));
  items().forEach((item) => item.addEventListener('click', () => { close(false); void choose(item); }));

  list.addEventListener('keydown', (e) => {
    const enabled = items().filter((item) => !item.disabled);
    const at = enabled.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') { e.preventDefault(); close(true); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); enabled[(at + 1) % enabled.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); enabled[(at - 1 + enabled.length) % enabled.length]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); enabled[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); enabled[enabled.length - 1]?.focus(); }
    else if (e.key === 'Tab') close(false);
  });

  document.addEventListener('click', (e) => {
    if (!list.hidden && !(e.target as Element).closest('.edit-menu')) close(false);
  });
}
