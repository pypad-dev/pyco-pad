// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const FIXTURE = `
  <div id="main-container"><div id="editor-wrapper"><div id="custom-editor-container">
    <div id="line-numbers"></div>
    <pre id="highlighting"><code id="highlighting-content"></code></pre>
    <textarea id="editing"></textarea>
  </div></div><div id="resizer"></div><div id="output-wrapper"><div id="output"></div></div></div>
  <span id="layout-icon"></span><button id="btn-layout"></button>
  <button id="btn-hide-output"></button><button id="btn-run"></button>`;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const overlay = () => $('highlighting-content').textContent;
const expectedOverlay = (v: string) => (v.endsWith('\n') ? v + ' ' : v);

function paste(target: HTMLElement, plain: string) {
  const ev = new Event('paste', { bubbles: true, cancelable: true }) as any;
  ev.clipboardData = { getData: (t: string) => (t === 'text/plain' ? plain : '') };
  target.dispatchEvent(ev);
  return ev as Event;
}

async function makeEditor() {
  const { Editor } = await import('../src/editor');
  return new Editor();
}

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
  document.body.innerHTML = FIXTURE;
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete (document as any).execCommand;
});

describe('Editor paste and highlight', () => {
  it('inserts pasted text with invisible characters removed and keeps the highlight layer identical', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue('x = 1\n');
    ta.selectionStart = ta.selectionEnd = ta.value.length;
    paste(ta, 'y\u200b = 2\n');
    expect(ta.value).toBe('x = 1\ny = 2\n');
    expect(overlay()).toBe(expectedOverlay(ta.value));
  });

  it('uses the browser insertion when it works, without inserting twice', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    (document as any).execCommand = (_c: string, _u: boolean, text: string) => {
      ta.value += text;
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    };
    editor.setValue('a');
    paste(ta, 'b');
    expect(ta.value).toBe('ab');
    expect(overlay()).toBe('ab');
  });

  it('repeated pastes all land and stay visible', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue('');
    for (let i = 0; i < 5; i++) paste(ta, 'x\n');
    expect(ta.value).toBe('x\nx\nx\nx\nx\n');
    expect(overlay()).toBe(expectedOverlay(ta.value));
  });

  it('leaves the paste to the browser when there is no plain text', async () => {
    await makeEditor();
    const ev = paste($<HTMLTextAreaElement>('editing'), '');
    expect(ev.defaultPrevented).toBe(false);
  });

  it('ignores pastes when read-only', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue('keep');
    editor.setReadOnly(true);
    const ev = paste(ta, 'nope');
    expect(ev.defaultPrevented).toBe(false);
    expect(ta.value).toBe('keep');
  });

  it('shows plain text without colouring for a very large document', async () => {
    const editor = await makeEditor();
    editor.setValue('if x\n'.repeat(60_000));
    expect($('highlighting-content').querySelector('span')).toBeNull();
    expect(overlay()?.length).toBe(300_001);
  });
});

describe('Editor when highlighting fails', () => {
  it('falls back to escaped plain text instead of leaving the layer stale', async () => {
    vi.doMock('../src/highlight', () => ({ highlightPython: () => { throw new Error('boom'); } }));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue('a < b');
    expect(overlay()).toBe('a < b');
    paste(ta, 'x');
    expect(overlay()).toBe(ta.value);
    vi.doUnmock('../src/highlight');
  });
});

describe('Editor output panel', () => {
  const container = () => $('main-container');
  const click = (id: string) => $(id).click();

  it('cycles side by side, stacked, hidden with the Layout button', async () => {
    await makeEditor();
    expect(container().classList.contains('vertical-split')).toBe(true);
    click('btn-layout');
    expect(container().classList.contains('horizontal-split')).toBe(true);
    click('btn-layout');
    expect(container().classList.contains('output-hidden')).toBe(true);
    click('btn-layout');
    expect(container().classList.contains('vertical-split')).toBe(true);
  });

  it('reveals the panel for a run, in the last layout, and does nothing when already visible', async () => {
    const editor = await makeEditor();
    editor.revealOutput();
    expect(container().classList.contains('vertical-split')).toBe(true);
    click('btn-layout');
    click('btn-hide-output');
    editor.revealOutput();
    expect(container().classList.contains('horizontal-split')).toBe(true);
    editor.revealOutput();
    expect(container().classList.contains('horizontal-split')).toBe(true);
  });

  it('falls back to the side-by-side layout when it starts hidden', async () => {
    localStorage.setItem('py_ide_layout', '2');
    const editor = await makeEditor();
    expect(container().classList.contains('output-hidden')).toBe(true);
    editor.revealOutput();
    expect(container().classList.contains('vertical-split')).toBe(true);
  });

  it('shows a matching icon for each layout', async () => {
    await makeEditor();
    const icon = () => $('layout-icon').querySelector('svg')!.getAttribute('data-layout');
    expect(icon()).toBe('side-by-side');
    click('btn-layout');
    expect(icon()).toBe('stacked');
    click('btn-layout');
    expect(icon()).toBe('code-only');
    click('btn-layout');
    expect(icon()).toBe('side-by-side');
  });

  it('gives every layout icon the same size', async () => {
    const { LAYOUT_ICONS } = await import('../src/layout-icons');
    const sizes = Object.values(LAYOUT_ICONS).map((svg) => svg.match(/width="([^"]+)" height="([^"]+)" viewBox="([^"]+)"/)!.slice(1).join('|'));
    expect(new Set(sizes).size).toBe(1);
  });
});

describe('Editor keyboard focus', () => {
  const key = (target: HTMLElement, k: string, init: KeyboardEventInit = {}) => {
    const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(ev);
    return ev;
  };

  it('Tab inserts four spaces and does not move focus', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue('');
    const ev = key(ta, 'Tab');
    expect(ev.defaultPrevented).toBe(true);
    expect(ta.value).toBe('    ');
  });

  it('Escape then Tab leaves the editor without inserting anything', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue('x');
    key(ta, 'Escape');
    const ev = key(ta, 'Tab');
    expect(ev.defaultPrevented).toBe(false);
    expect(ta.value).toBe('x');
  });

  it('only the next Tab after Escape leaves; the one after indents again', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue('');
    key(ta, 'Escape');
    key(ta, 'Tab');
    const ev = key(ta, 'Tab');
    expect(ev.defaultPrevented).toBe(true);
    expect(ta.value).toBe('    ');
  });

  it('typing something else after Escape cancels it', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue('');
    key(ta, 'Escape');
    key(ta, 'a');
    expect(key(ta, 'Tab').defaultPrevented).toBe(true);
  });

  it('a modifier key between Escape and Tab does not cancel it', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue('');
    key(ta, 'Escape');
    key(ta, 'Shift');
    expect(key(ta, 'Tab').defaultPrevented).toBe(false);
  });

  it('losing focus cancels a pending Escape', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue('');
    key(ta, 'Escape');
    ta.dispatchEvent(new Event('blur'));
    expect(key(ta, 'Tab').defaultPrevented).toBe(true);
  });

  it('Shift+Tab de-indents the line, and does not move the focus', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue('    x');
    ta.setSelectionRange(5, 5);
    const ev = key(ta, 'Tab', { shiftKey: true });
    expect(ev.defaultPrevented).toBe(true);
    expect(ta.value).toBe('x');
  });
  it('Shift+Tab de-indents every selected line', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue('    a\n        b\nc');
    ta.setSelectionRange(0, 14);
    key(ta, 'Tab', { shiftKey: true });
    expect(ta.value).toBe('a\n    b\nc');
  });
  it('Escape then Shift+Tab leaves the editor, the way out for keyboard users, without changing anything', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue('    x');
    ta.setSelectionRange(5, 5);
    key(ta, 'Escape');
    const ev = key(ta, 'Tab', { shiftKey: true });
    expect(ev.defaultPrevented).toBe(false);
    expect(ta.value).toBe('    x');
  });

  it('Tab is left alone in a read-only editor', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setReadOnly(true);
    expect(key(ta, 'Tab').defaultPrevented).toBe(false);
  });

  it('moving the mouse over the editor does not take focus', async () => {
    await makeEditor();
    const other = document.createElement('input');
    document.body.appendChild(other);
    other.focus();
    $('editor-wrapper').dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    expect(document.activeElement).toBe(other);
  });

  it('clicking the gutter focuses the editor', async () => {
    await makeEditor();
    $('line-numbers').click();
    expect(document.activeElement).toBe($('editing'));
  });
});

describe('Editor keeping the colour layer matched to the text', () => {
  const setup = async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    let repaired = 0;
    editor.onRepaired = () => repaired++;
    return { editor, ta, repaired: () => repaired };
  };

  it('redraws the layer, and says so, when the text changed without an input event (a browser restoring a form)', async () => {
    const { editor, ta, repaired } = await setup();
    editor.setValue('x = 1');
    ta.value = 'total = 1'; // as when the browser puts the form back on Back
    vi.advanceTimersByTime(1000);
    expect(overlay()).toBe('total = 1');
    expect(repaired()).toBe(1);
  });
  it('redraws a layer that something else changed (a translation of the page, an extension)', async () => {
    const { editor, repaired } = await setup();
    editor.setValue('for x in y:');
    $('highlighting-content').textContent = 'para x en y:';
    vi.advanceTimersByTime(1000);
    expect(overlay()).toBe('for x in y:');
    expect(repaired()).toBe(1);
  });
  it('leaves a layer that matches alone, whatever the text ends with', async () => {
    const { editor, ta, repaired } = await setup();
    editor.setValue('a\n');
    vi.advanceTimersByTime(3000);
    ta.dispatchEvent(new Event('focus'));
    ta.dispatchEvent(new KeyboardEvent('keyup', { key: 'a' }));
    expect(repaired()).toBe(0);
  });
  it('checks when the page comes back, and on focus', async () => {
    const { editor, ta, repaired } = await setup();
    editor.setValue('x');
    ta.value = 'y';
    window.dispatchEvent(new Event('pageshow'));
    expect(overlay()).toBe('y');
    ta.value = 'z';
    ta.dispatchEvent(new Event('focus'));
    expect(overlay()).toBe('z');
    expect(repaired()).toBe(2);
  });
});

describe('Editor edit tools', () => {
  const key = (target: HTMLElement, k: string, init: KeyboardEventInit = {}) => {
    const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(ev);
    return ev;
  };
  const setup = async (text: string, a: number, b = a) => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue(text);
    ta.setSelectionRange(a, b);
    return { editor, ta };
  };

  it('indents the selected lines, keeps them selected and redraws the layer', async () => {
    const { editor, ta } = await setup('a\nb\nc', 0, 3);
    editor.applyTool('indent');
    expect(ta.value).toBe('    a\n    b\nc');
    expect([ta.selectionStart, ta.selectionEnd]).toEqual([0, 11]);
    expect(overlay()).toBe(expectedOverlay(ta.value));
  });
  it('de-indents, comments and uncomments', async () => {
    const { editor, ta } = await setup('    a\n    b', 0, 11);
    editor.applyTool('comment');
    expect(ta.value).toBe('    # a\n    # b');
    editor.applyTool('uncomment');
    expect(ta.value).toBe('    a\n    b');
    editor.applyTool('dedent');
    expect(ta.value).toBe('a\nb');
  });
  it('tells the page when the text changes, as typing does (so it is saved)', async () => {
    const { editor, ta } = await setup('x', 0);
    let inputs = 0;
    ta.addEventListener('input', () => inputs++);
    editor.applyTool('indent');
    expect(inputs).toBeGreaterThan(0);
  });
  it('does nothing in a read-only editor', async () => {
    const { editor, ta } = await setup('x', 0);
    editor.setReadOnly(true);
    editor.applyTool('indent');
    expect(ta.value).toBe('x');
  });

  it('Tab with several lines selected indents them, and does not replace them with spaces', async () => {
    const { ta } = await setup('one\ntwo\nthree', 0, 7);
    key(ta, 'Tab');
    expect(ta.value).toBe('    one\n    two\nthree');
  });
  it('Tab with part of a line selected indents that line, and keeps the selected word', async () => {
    const { ta } = await setup('total = 1', 0, 5);
    key(ta, 'Tab');
    expect(ta.value).toBe('    total = 1');
  });
  it('Tab with nothing selected still inserts four spaces', async () => {
    const { ta } = await setup('x', 1);
    key(ta, 'Tab');
    expect(ta.value).toBe('x    ');
  });
  it('Enter at the very start of the text does not take the indentation of a later line', async () => {
    const { ta } = await setup('\n    x = 1', 0);
    key(ta, 'Enter');
    expect(ta.value).toBe('\n\n    x = 1');
  });
});

describe('Editor plain mode', () => {
  const key = (target: HTMLElement, k: string) => target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

  it('shows the code as the textarea\'s own text: the colour layer is empty and the body says so', async () => {
    const editor = await makeEditor();
    editor.setValue('for x in y:\n    pass');
    editor.setPlain(true);
    expect(document.body.classList.contains('plain-editor')).toBe(true);
    expect(overlay()).toBe('');
    expect(editor.getValue()).toBe('for x in y:\n    pass');
  });
  it('keeps the line numbers, and keeps Tab and typing working', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setPlain(true);
    editor.setValue('a\nb\nc');
    expect($('line-numbers').textContent).toBe('1\n2\n3\n');
    ta.setSelectionRange(0, 0);
    key(ta, 'Tab');
    expect(ta.value).toBe('    a\nb\nc');
    expect(overlay()).toBe('');
  });
  it('does not try to repair a layer it is not drawing', async () => {
    const editor = await makeEditor();
    editor.setPlain(true);
    editor.setValue('x');
    $<HTMLTextAreaElement>('editing').value = 'y';
    expect(editor.reconcile()).toBe(false);
  });
  it('draws the colours again when switched back', async () => {
    const editor = await makeEditor();
    editor.setValue('for x in y:');
    editor.setPlain(true);
    editor.setPlain(false);
    expect(document.body.classList.contains('plain-editor')).toBe(false);
    expect(overlay()).toBe('for x in y:');
    expect($('highlighting-content').innerHTML).toContain('token-keyword');
  });
});

describe('Editor clipboard buttons and Backspace', () => {
  it('runs the browser\'s own commands for the buttons, and says if the browser did not', async () => {
    const editor = await makeEditor();
    editor.setValue('x');
    $<HTMLTextAreaElement>('editing').setSelectionRange(0, 1);
    const calls: string[] = [];
    (document as any).execCommand = (name: string) => { calls.push(name); return name !== 'redo'; };
    expect(editor.command('copy')).toBe(true);
    expect(editor.command('redo')).toBe(false);
    expect(calls).toEqual(['copy', 'redo']);
    delete (document as any).execCommand;
    expect(editor.command('undo')).toBe(false);
  });
  it('does not call it a refusal when Cut or Copy has nothing selected', async () => {
    const editor = await makeEditor();
    editor.setValue('x');
    (document as any).execCommand = () => false; // (the browser would say no to an empty selection)
    expect(editor.command('copy')).toBe(true);
    expect(editor.command('cut')).toBe(true);
    expect(editor.command('undo')).toBe(false);
  });
  it('lets a read-only editor copy and select all, but not cut or undo', async () => {
    const editor = await makeEditor();
    editor.setValue('x');
    editor.setReadOnly(true);
    (document as any).execCommand = () => true;
    expect(editor.command('copy')).toBe(true);
    expect(editor.command('selectAll')).toBe(true);
    expect(editor.command('cut')).toBe(false);
    expect(editor.command('undo')).toBe(false);
  });
  it('pastes from the clipboard with invisible characters removed', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue('a');
    ta.setSelectionRange(1, 1);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: () => Promise.resolve('b\u200bc') } });
    expect(await editor.pasteFromClipboard()).toBe(true);
    expect(ta.value).toBe('abc');
  });
  it('says so when the browser will not let the page read the clipboard', async () => {
    const editor = await makeEditor();
    editor.setValue('a');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: () => Promise.reject(new DOMException('no', 'NotAllowedError')) } });
    expect(await editor.pasteFromClipboard()).toBe(false);
    expect($<HTMLTextAreaElement>('editing').value).toBe('a');
  });
  it('Backspace over indentation removes four spaces, but Ctrl or Cmd+Backspace is left to the browser', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    const back = (init: KeyboardEventInit = {}) => { const e = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true, ...init }); ta.dispatchEvent(e); return e; };
    editor.setValue('        x');
    ta.setSelectionRange(8, 8);
    expect(back({ ctrlKey: true }).defaultPrevented).toBe(false);
    expect(back({ metaKey: true }).defaultPrevented).toBe(false);
    expect(back({ altKey: true }).defaultPrevented).toBe(false);
    expect(back().defaultPrevented).toBe(true);
    expect(ta.value).toBe('    x');
  });
});

describe('Editor toggle comment shortcut', () => {
  const key = (target: HTMLElement, init: KeyboardEventInit) => {
    const ev = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(ev);
    return ev;
  };
  const setup = async (text: string, a: number, b = a) => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setValue(text);
    ta.setSelectionRange(a, b);
    return { editor, ta };
  };

  it('Ctrl+/ comments the selected lines, and again takes the comment off', async () => {
    const { ta } = await setup('a\nb', 0, 3);
    expect(key(ta, { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(ta.value).toBe('# a\n# b');
    key(ta, { ctrlKey: true });
    expect(ta.value).toBe('a\nb');
  });
  it('Cmd+/ does the same, for a Mac', async () => {
    const { ta } = await setup('x = 1', 0);
    key(ta, { metaKey: true });
    expect(ta.value).toBe('# x = 1');
  });
  it('works when the keyboard needs Shift to type a /', async () => {
    const { ta } = await setup('x', 0);
    key(ta, { ctrlKey: true, shiftKey: true });
    expect(ta.value).toBe('# x');
  });
  it('is not taken for AltGr (Ctrl+Alt), and a plain / is typed as usual', async () => {
    const { ta } = await setup('x', 0);
    expect(key(ta, { ctrlKey: true, altKey: true }).defaultPrevented).toBe(false);
    expect(key(ta, {}).defaultPrevented).toBe(false);
    expect(ta.value).toBe('x');
  });
  it('does nothing in a read-only editor', async () => {
    const { editor, ta } = await setup('x', 0);
    editor.setReadOnly(true);
    key(ta, { ctrlKey: true });
    expect(ta.value).toBe('x');
  });
});

describe('Editor and an earlier version shown over it', () => {
  it('takes the focus when the code area is clicked, but not when the click is on the version shown over it (its text is for selecting)', async () => {
    document.body.innerHTML = FIXTURE.replace('<textarea id="editing"></textarea>', '<textarea id="editing"></textarea><div id="history-panel"><pre id="history-view">old text</pre></div>');
    const { Editor } = await import('../src/editor');
    new Editor();
    const ta = $<HTMLTextAreaElement>('editing');
    $('custom-editor-container').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(document.activeElement).toBe(ta);
    ta.blur();
    expect(document.activeElement).not.toBe(ta);
    $('history-view').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(document.activeElement).not.toBe(ta);
  });
});

describe('Editor as a code editor for the rest of the pad', () => {
  it('tells listeners about typing and edits, not about setValue', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    let calls = 0;
    editor.onInput(() => calls++);
    editor.setValue('x');
    expect(calls).toBe(0);
    ta.value = 'xy';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    expect(calls).toBe(1);
    ta.setSelectionRange(0, 0);
    editor.applyTool('indent');
    expect(calls).toBeGreaterThan(1);
  });
  it('can be switched off while an earlier version is shown, and on again', async () => {
    const editor = await makeEditor();
    const ta = $<HTMLTextAreaElement>('editing');
    editor.setInert(true);
    expect(ta.hasAttribute('inert')).toBe(true);
    editor.setInert(false);
    expect(ta.hasAttribute('inert')).toBe(false);
  });
});

