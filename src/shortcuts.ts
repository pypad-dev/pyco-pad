// The keyboard shortcuts shown in the edit menu and in the shortcuts list, in the form the person's keyboard uses: the browser does Cut, Copy, Paste and Undo itself
// (Cmd on a Mac, Ctrl elsewhere), so these only name them.

export type Platform = 'mac' | 'other';

interface PlatformSource {
  platform?: string;
  userAgentData?: { platform?: string };
}

/** The keyboard's platform. An iPad reports as a Mac, which is right for an external keyboard. */
export function platformOf(source: PlatformSource = navigator as PlatformSource): Platform {
  const name = source.userAgentData?.platform || source.platform || '';
  return /mac|iphone|ipad|ipod/i.test(name) ? 'mac' : 'other';
}

export interface Shortcut {
  id: string;
  name: string;
  mac: string;
  other: string;
}

export const SHORTCUTS: Shortcut[] = [
  { id: 'undo', name: 'Undo', mac: '⌘Z', other: 'Ctrl+Z' },
  { id: 'redo', name: 'Redo', mac: '⇧⌘Z', other: 'Ctrl+Y' },
  { id: 'cut', name: 'Cut', mac: '⌘X', other: 'Ctrl+X' },
  { id: 'copy', name: 'Copy', mac: '⌘C', other: 'Ctrl+C' },
  { id: 'paste', name: 'Paste', mac: '⌘V', other: 'Ctrl+V' },
  { id: 'selectAll', name: 'Select all', mac: '⌘A', other: 'Ctrl+A' },
  { id: 'indent', name: 'Indent (the lines selected, or four spaces)', mac: 'Tab', other: 'Tab' },
  { id: 'dedent', name: 'De-indent', mac: '⇧Tab', other: 'Shift+Tab' },
  { id: 'toggleComment', name: 'Toggle comment', mac: '⌘/', other: 'Ctrl+/' },
  { id: 'open', name: 'Open a file', mac: '⌘O', other: 'Ctrl+O' },
  { id: 'save', name: 'Download the code as a file', mac: '⌘S', other: 'Ctrl+S' },
  { id: 'saveAs', name: 'Download under a name you give', mac: '⇧⌘S', other: 'Ctrl+Shift+S' },
  { id: 'run', name: 'Run the code', mac: '⌘↵ or ⇧↵', other: 'Ctrl+Enter or Shift+Enter' },
  { id: 'leave', name: 'Leave the editor (keyboard users)', mac: 'Esc, then Tab or ⇧Tab', other: 'Esc, then Tab or Shift+Tab' },
];

/** The shortcuts that only mean something where the CODE bar is on (files.ts). */
export const FILE_SHORTCUTS = ['open', 'save', 'saveAs'];

export function shortcutLabel(id: string, platform: Platform = platformOf()): string {
  const shortcut = SHORTCUTS.find((s) => s.id === id);
  return shortcut ? shortcut[platform] : '';
}
