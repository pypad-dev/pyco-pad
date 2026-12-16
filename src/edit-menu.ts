import type { Tool } from './edit-tools';
import { FILE_SHORTCUTS, SHORTCUTS, platformOf, shortcutLabel, type Platform } from './shortcuts';
import { showNotice } from './notice';
import { makeDialog } from './dialog';

interface MenuEditor {
  readonly isReadOnly: boolean;
  applyTool(tool: Tool): void;
  command(name: 'cut' | 'copy' | 'undo' | 'redo' | 'selectAll'): boolean;
  pasteFromClipboard(): Promise<boolean>;
}

/** What the file items in the menu do (file-bar.ts); where the CODE bar is off there are none, and the items are not in the menu. */
export interface FileActions {
  newFile(): void;
  open(): void;
  save(): void;
  saveAs(): void;
  reset(): void;
}

const $ = (id: string) => document.getElementById(id) as HTMLElement;
// The hamburger menu in the toolbar: the clipboard and editing aids for the code (edit-tools.ts, docs/EDITOR.md), and a way to the settings and the shortcuts.
// A menu button as assistive technology expects: it opens with Enter, Space or a click, the arrow keys move, Escape closes and returns to the button.
// It does not replace the browser's right-click menu, where students look for Cut, Copy and Paste.
export function setupEditMenu(editor: MenuEditor, platform: Platform = platformOf(), files: FileActions | null = null) {
  const button = $('btn-edit-menu');
  const list = $('edit-menu-list');
  if (!files) document.getElementById('file-menu-items')?.remove(); // (out of the menu, so the arrow keys never land on them)
  const items = () => Array.from(list.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));

  // the shortcut beside each item, as this keyboard has it (Cmd on a Mac, Ctrl elsewhere)
  list.querySelectorAll<HTMLElement>('[data-shortcut]').forEach((kbd) => { kbd.textContent = shortcutLabel(kbd.dataset.shortcut!, platform); });

  // Keyboard shortcuts
  const shortcutsBody = ($('shortcuts-table') as HTMLTableElement).tBodies[0];
  for (const shortcut of SHORTCUTS) {
    if (!files && FILE_SHORTCUTS.includes(shortcut.id)) continue;
    const row = shortcutsBody.insertRow();
    row.insertCell().textContent = shortcut.name;
    const keys = document.createElement('kbd');
    keys.textContent = shortcut[platform];
    row.insertCell().append(keys);
  }
  const shortcutsDialog = makeDialog($('shortcuts-dialog'), () => $('shortcuts-dialog').querySelector<HTMLElement>('[data-close]')!, () => button);

  // The open menu hangs over the CODE bar: while it is open the bar is not pressable or read out, as nothing behind a menu is (and it is not half hidden under it)
  const coveredBar = document.getElementById('code-bar');
  const close = (backToButton: boolean) => {
    coveredBar?.removeAttribute('inert');
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (backToButton) button.focus();
  };
  const open = () => {
    items().forEach((item) => { item.disabled = editor.isReadOnly && !item.hasAttribute('data-readonly-ok'); }); // nothing to edit while the pad is read-only
    coveredBar?.setAttribute('inert', '');
    list.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    items().find((item) => !item.disabled)?.focus();
  };

  async function choose(item: HTMLButtonElement) {
    const { tool, command, action } = item.dataset;
    if (tool) { editor.applyTool(tool as Tool); return; } // (it puts the focus back in the editor, with the selection)
    if (command) {
      const done = editor.command(command as 'cut' | 'copy' | 'undo' | 'redo' | 'selectAll');
      if (!done && (command === 'cut' || command === 'copy')) showNotice(`Your browser did not allow that. Press ${shortcutLabel(command, platform)}.`);
      return;
    }
    switch (action) {
      case 'paste':
        if (!(await editor.pasteFromClipboard())) showNotice(`Your browser does not let a button paste. Press ${shortcutLabel('paste', platform)}.`);
        break;
      case 'new': files?.newFile(); break;
      case 'open': files?.open(); break;
      case 'save': files?.save(); break;
      case 'saveAs': files?.saveAs(); break;
      case 'reset': files?.reset(); break;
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
