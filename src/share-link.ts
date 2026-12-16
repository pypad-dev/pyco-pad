import type { CodeEditor } from './code-editor';
import { decode } from './code-image/format';
import { showNotice } from './notice';
import { readAddress, shareHash } from './address';
import { currentTheme } from './theme';

/** Settings: also put the theme and layout in the link Share copies. Off unless chosen, so a link is just the code. */
export const SHARE_LOOK_KEY = 'py_ide_share_look';
export function readShareLook(): boolean {
  try {
    return localStorage.getItem(SHARE_LOOK_KEY) === 'true';
  } catch {
    return false;
  }
}

declare var LZString: any;

// Code in the address (address.ts): `#c=` is the code compressed (what Share copies), `#b=` is plain base64 (a code image's link, code-image.ts). Loaded at the start and when the address changes.
export function setupCodeFromAddress(editor: Pick<CodeEditor, 'setValue'>) {
  const load = () => {
    const { code } = readAddress();
    if (code?.form === 'b') {
      const text = decode(code.value);
      if (text) editor.setValue(text);
    } else if (code?.form === 'c') {
      try {
        if (typeof LZString !== 'undefined') {
          const text = LZString.decompressFromEncodedURIComponent(code.value);
          if (text) editor.setValue(text);
        }
      } catch (e) {
        console.error('Failed to decompress code from URL', e);
      }
    }
  };
  load();
  window.addEventListener('hashchange', load);
}

// The Share button: copies a link that holds the code. Not offered when there is an answer box to save into (the code belongs to the question, not to a link).
export function setupShare(editor: Pick<CodeEditor, 'getValue'>, hidden: boolean, fileName: () => string | null = () => null) {
  const button = document.getElementById('btn-share');
  if (!button) return;
  if (hidden) { button.style.display = 'none'; return; }
  button.addEventListener('click', () => {
    if (typeof LZString === 'undefined') return;
    const url = new URL(window.location.href);
    const look = readShareLook() ? { theme: currentTheme(), layout: document.documentElement.dataset.layout ?? 'side' } : null;
    url.hash = shareHash(LZString.compressToEncodedURIComponent(editor.getValue()), look, window.location.hash, fileName());
    // Said in the notice line under the toolbar, which is announced to screen readers and can be dismissed (the button itself does not change, so the toolbar does not shift)
    navigator.clipboard.writeText(url.href).then(
      () => showNotice('Shareable URL copied to clipboard.'),
      () => showNotice('Your browser did not allow copying the link.'),
    );
  });
}
