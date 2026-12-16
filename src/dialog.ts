// A small modal dialog, as the pad's dialogs (keyboard shortcuts, unsaved changes, file name) are all made.

const FOCUSABLE = 'button:not(:disabled), input, select, textarea, a[href]';

/** A small modal dialog: opens over the page, keeps the Tab key inside it, closes with Escape, its close button or a click outside, and gives the focus back. */
export function makeDialog(overlay: HTMLElement, firstFocus: () => HTMLElement, returnTo: () => HTMLElement, onClose?: () => void) {
  const close = (giveFocusBack = true) => {
    overlay.style.display = 'none';
    if (giveFocusBack) returnTo().focus();
    onClose?.();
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
