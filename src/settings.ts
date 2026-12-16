import type { CodeEditor } from './code-editor';
import { setupTheme } from './theme';
import { readVersion } from './version';
import { SHARE_LOOK_KEY, readShareLook } from './share-link';
import { FONT_SIZE_KEY, clampFontSize, readSavedFontSize } from './font-size';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
export const PLAIN_KEY = 'py_ide_plain';

// The Settings panel: opens from the gear and the edit menu, closes with Escape, its button or a click outside, and gives the focus back to the gear. It holds the theme (theme.ts),
// the plain editor setting (no syntax colours) and the font size, each kept in this browser. `onFontSize` is told the size at the start and after each change.
export function setupSettings(editor: Pick<CodeEditor, 'setPlain'>, onFontSize: (pt: number) => void, shareHidden = false) {
  const gear = $('btn-config') as HTMLButtonElement;
  const modal = $('settings-modal');
  const themeSelect = $('theme-select') as HTMLSelectElement;

  setupTheme(themeSelect);

  // Plain editor: no syntax colours, the code is the textarea's own text.
  const plain = $('plain-editor') as HTMLInputElement;
  let savedPlain = false;
  try {
    savedPlain = localStorage.getItem(PLAIN_KEY) === 'true';
  } catch (e) {
    console.warn('Cannot read plain editor setting from localStorage:', e);
  }
  plain.checked = savedPlain;
  editor.setPlain(savedPlain);
  plain.addEventListener('change', () => {
    editor.setPlain(plain.checked);
    try {
      localStorage.setItem(PLAIN_KEY, String(plain.checked));
    } catch (e) {
      console.warn('Cannot save plain editor setting to localStorage:', e);
    }
  });

  // Share's theme and layout: the setting means nothing where Share is not offered (an answer box), so it is not shown there.
  const shareLook = $('share-look') as HTMLInputElement;
  $('share-look-row').hidden = shareHidden;
  shareLook.checked = readShareLook();
  shareLook.addEventListener('change', () => {
    try {
      localStorage.setItem(SHARE_LOOK_KEY, String(shareLook.checked));
    } catch (e) {
      console.warn('Cannot save the share setting to localStorage:', e);
    }
  });

  // Font size. Only a change made with the buttons is saved, so an untouched pad follows whatever the default is.
  let fontSize = readSavedFontSize(localStorage);
  const showFontSize = (save: boolean) => {
    $('font-size-display').textContent = fontSize + ' pt';
    document.documentElement.style.setProperty('--editor-font-size', fontSize + 'pt');
    if (save) {
      try {
        localStorage.setItem(FONT_SIZE_KEY, String(fontSize));
      } catch (e) {
        console.warn('Cannot save font size to localStorage:', e);
      }
    }
    onFontSize(fontSize);
  };
  const changeFontSize = (delta: number) => {
    const next = clampFontSize(fontSize + delta);
    if (next === fontSize) return;
    fontSize = next;
    showFontSize(true);
  };
  $('btn-font-inc').addEventListener('click', () => changeFontSize(1));
  $('btn-font-dec').addEventListener('click', () => changeFontSize(-1));
  showFontSize(false);

  // Opening and closing
  let versionRead = false;
  gear.addEventListener('click', () => {
    modal.style.display = 'flex';
    themeSelect.focus(); // (so the keyboard is in the panel: Escape closes it, and the focus goes back to the gear)
    if (!versionRead) { // (asked for when first wanted, not on every load)
      versionRead = true;
      readVersion().then((version) => { $('app-version').textContent = version; });
    }
  });
  const close = () => {
    modal.style.display = 'none';
    gear.focus(); // (it can be opened from the menu too, which is closed by then)
  };
  $('btn-close-settings').addEventListener('click', close);
  modal.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

  return { close };
}
