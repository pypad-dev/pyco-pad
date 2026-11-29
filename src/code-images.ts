import { readPayload } from './code-image/format';
import { paint, toLines } from './code-image/render';

/**
 * Replaces each <div data-code-image="<base64>&alt=<text>"> in the page with the code drawn as a picture, so there is no text to select or copy.
 * The same payload as a code-image address (docs/CODE-IMAGE.md), so the helper in the pad makes both.
 */
export function render(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-code-image]:not([data-rendered])').forEach((el) => {
    el.setAttribute('data-rendered', 'true');
    const payload = readPayload(el.getAttribute('data-code-image') ?? '');
    if (!payload.ok) {
      el.textContent = 'This code image cannot be read.';
      return;
    }
    const canvas = document.createElement('canvas');
    paint(canvas, toLines(payload.code));
    canvas.style.display = 'block';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', payload.alt || 'Code, shown as an image');
    el.style.overflowX = 'auto'; // a long line scrolls in its own box, not the page
    el.style.userSelect = 'none';
    el.replaceChildren(canvas);
  });
}
