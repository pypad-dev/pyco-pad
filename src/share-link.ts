import type { CodeEditor } from './code-editor';
import { decode } from './code-image/format';
import { showNotice } from './notice';
import { readAddress } from './address';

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
export function setupShare(editor: Pick<CodeEditor, 'getValue'>, hidden: boolean) {
  const button = document.getElementById('btn-share');
  if (!button) return;
  if (hidden) { button.style.display = 'none'; return; }
  button.addEventListener('click', () => {
    if (typeof LZString === 'undefined') return;
    const url = new URL(window.location.href);
    url.hash = 'c=' + LZString.compressToEncodedURIComponent(editor.getValue());
    // Said in the notice line under the toolbar, which is announced to screen readers and can be dismissed (the button itself does not change, so the toolbar does not shift)
    navigator.clipboard.writeText(url.href).then(
      () => showNotice('Shareable URL copied to clipboard.'),
      () => showNotice('Your browser did not allow copying the link.'),
    );
  });
}
