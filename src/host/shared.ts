import { desiredHeight } from '../frame-sizing';
import { SIZING } from '../protocol';

// What the scripts a question page loads have in common: where they came from, how a pad's frame looks and is addressed, and the embeds on the page.

export const DEFAULT_BASE = 'https://pythoncodepad.com';

/**
 * The folder a script was loaded from (so the same version loads the rest), without a trailing slash; the site's own when it is not known.
 * A doubled slash in the address (`https://site//v1.2.0/…`, from a question written by hand) is made one: the site answers it with a redirect, which a script tag follows but a
 * fetch from another site is not allowed to (the setup and start checks fetch the files).
 */
export function folderOf(script: HTMLScriptElement | null): string {
  if (script && script.src) {
    try {
      const folder = new URL('.', script.src);
      folder.pathname = folder.pathname.replace(/\/{2,}/g, '/');
      return folder.href.replace(/\/$/, '');
    } catch { /* keep the default */ }
  }
  return DEFAULT_BASE;
}

/** The background the pad's frame starts with, from the theme the student chose earlier on this site (the pad then says its own: PYCOPAD_THEME). */
export function widgetBackground(): string {
  let theme = 'dark';
  try {
    theme = localStorage.getItem('py_ide_theme') || 'dark';
  } catch { /* storage blocked */ }
  return theme === 'light' ? '#ffffff' : '#1e1e1e';
}

/** The frame-height numbers, the pad's own (the protocol's SIZING and the formula of src/frame-sizing.ts). `accepts` is for a height a pad reports. */
export const sizing: PycopadSizing = {
  least: SIZING.least,
  fallback: SIZING.fallback,
  initialHeight: (rows: number) => desiredHeight(rows, SIZING.fontPt),
  accepts: (height: unknown): height is number => typeof height === 'number' && isFinite(height) && height >= SIZING.least,
};

export const strings = (): Record<string, string> => window.PYTHON_IDE_STRINGS;

/** A frame for a pad, looking as they all do. */
export function makePadFrame(height: string | number, background: string): PadFrame {
  const frame = document.createElement('iframe') as PadFrame;
  frame.setAttribute('title', (window.PYTHON_IDE_STRINGS && window.PYTHON_IDE_STRINGS.iframeTitle) || 'Python code editor');
  frame.setAttribute('width', '100%');
  frame.setAttribute('height', String(height));
  frame.style.width = '100%';
  frame.style.border = 'none';
  frame.style.outline = 'none';
  frame.style.borderRadius = '8px';
  frame.style.overflow = 'hidden';
  frame.style.background = background;
  return frame;
}

/**
 * The pad's address for a question: its rows, the options the question's script asked for, the editor and the engine, after `#`. The part after `#` is not part of what a browser
 * keeps a page under, so every question asks for the same address and the browser keeps one copy of the pad's page (src/address.ts; the pad also reads options after `?`).
 */
export function padAddress(base: string, embed: HTMLElement, rows: number): string {
  const options = ['sync=true'];
  if (rows > 0) options.push(`rows=${rows}`);
  // Question options: data-notes and data-save-output on the embed switch on the notes view and the saved output.
  if (embed.getAttribute('data-notes') === 'true') options.push('notes=true');
  if (embed.getAttribute('data-save-output') === 'true') options.push('saveOutput=true');
  // data-editor="cm6" asks for the CodeMirror 6 editor (docs/EDITOR.md); without it the pad uses the textarea editor.
  if (embed.getAttribute('data-editor') === 'cm6') options.push('editor=cm6');
  // data-kernel="worker" asks for Python in a worker (docs/KERNEL.md): the Run button becomes Stop while the code runs.
  if (embed.getAttribute('data-kernel') === 'worker') options.push('kernel=worker');
  return `${base}/#${options.join('&')}`;
}

/** The pad frame a window belongs to, among the ones these scripts made. */
export function padFrameOf(source: MessageEventSource | null): PadFrame | undefined {
  return (Array.from(document.querySelectorAll('iframe[data-lms-widget]')) as PadFrame[]).find((f) => f.contentWindow === source);
}

const EMBEDS = '.python-ide-embed:not([data-initialized]), script[data-create-pad]:not([data-initialized]), pyco-pad:not([data-initialized])';

/**
 * The embeds on the page that have not been set up: `<div class="python-ide-embed">`, a `<script data-create-pad>` (made into a div that keeps its data attributes), and
 * `<pyco-pad>` (made into a div that keeps its attributes, with its text kept as the starter code).
 */
export function collectEmbeds(): HTMLElement[] {
  const embeds: HTMLElement[] = [];
  document.querySelectorAll<HTMLElement>(EMBEDS).forEach((target) => {
    target.setAttribute('data-initialized', 'true');
    let embed = target;
    let starterCode = '';
    const tag = target.tagName.toLowerCase();
    if (tag === 'pyco-pad') {
      starterCode = (target.textContent || '').trim();
      embed = document.createElement('div');
      embed.className = 'python-ide-embed';
      embed.setAttribute('data-initialized', 'true');
      Array.from(target.attributes).forEach((attr) => {
        if (attr.name !== 'data-initialized') embed.setAttribute(attr.name, attr.value);
      });
      target.parentNode!.insertBefore(embed, target);
      target.remove();
    } else if (tag === 'script') {
      embed = document.createElement('div');
      embed.className = 'python-ide-embed';
      embed.setAttribute('data-initialized', 'true');
      Array.from(target.attributes).forEach((attr) => {
        if (attr.name.startsWith('data-') && attr.name !== 'data-initialized' && attr.name !== 'data-create-pad') embed.setAttribute(attr.name, attr.value);
      });
      target.parentNode!.insertBefore(embed, target);
    }
    embed._starterCode = starterCode;
    embeds.push(embed);
  });
  return embeds;
}

/** True when the page has embeds that have not been set up. */
export const hasEmbeds = (): boolean => document.querySelectorAll(EMBEDS).length > 0;

/** The resize handle in the lower right of a pad, drawn as a textarea's is; `style` places it. */
export function makeResizeHandle(style: string, background: string, title: string): HTMLDivElement {
  const handle = document.createElement('div');
  handle.className = 'lms-widget-resize-handle';
  handle.title = title;
  handle.style.cssText = style;
  handle.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block; pointer-events: none;">
          <path d="M12 4L4 12M12 8L8 12M12 12L12 12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
      `;
  handle.style.color = background === '#ffffff' ? '#666' : '#bbb';
  handle.addEventListener('mouseenter', () => { handle.style.opacity = '1'; });
  handle.addEventListener('mouseleave', () => { handle.style.opacity = '0.5'; });
  return handle;
}
