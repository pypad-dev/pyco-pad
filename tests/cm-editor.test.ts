// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { language } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import type { EditorState } from '@codemirror/state';

// The CodeMirror 6 editor in jsdom, which has no layout: the few measuring calls CodeMirror makes are stubbed to say nothing is measurable.
const FIXTURE = `
  <div id="main-container"><div id="editor-wrapper"><div id="custom-editor-container">
    <div id="line-numbers">1</div>
    <div id="code-overlay-wrapper"><pre id="highlighting"></pre><textarea id="editing"></textarea><span id="editor-help"></span><div id="history-panel" hidden></div></div>
  </div></div><div id="resizer"></div><div id="output-wrapper"><div id="output"></div></div></div>
  <span id="layout-icon"></span><button id="btn-layout"></button><button id="btn-hide-output"></button><button id="btn-run"></button>`;

beforeAll(() => {
  const rect = { x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0, toJSON() {} };
  (Range.prototype as any).getClientRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
  (Range.prototype as any).getBoundingClientRect = () => rect;
});

let editor: import('../src/cm-editor').CmEditor;
let view: EditorView;
const text = () => editor.getValue();

async function make() {
  const { CmEditor } = await import('../src/cm-editor');
  editor = new CmEditor();
  view = (editor as any).view;
  return editor;
}
const key = (k: string, init: KeyboardEventInit = {}) => {
  const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  view.contentDOM.dispatchEvent(ev);
  return ev;
};
const select = (from: number, to = from) => view.dispatch({ selection: { anchor: from, head: to } });

beforeEach(async () => {
  vi.resetModules();
  localStorage.clear();
  document.body.className = '';
  document.body.innerHTML = FIXTURE;
  await make();
});
afterEach(() => { vi.restoreAllMocks(); delete (document as any).execCommand; });

describe('CmEditor as the pad\'s code editor', () => {
  it('is mounted in the code area, and the textarea editor\'s layers are switched off by the body class', () => {
    expect(document.getElementById('cm-host')!.parentElement!.id).toBe('code-overlay-wrapper');
    expect(document.body.classList.contains('uses-cm6')).toBe(true);
  });
  it('keeps the unused textarea out of the way of assistive technology and the Tab key', () => {
    const unused = document.getElementById('editing')!;
    expect(unused.getAttribute('aria-hidden')).toBe('true');
    expect(unused.getAttribute('tabindex')).toBe('-1');
  });
  it('gives back the text it was given, with the cursor at the start', () => {
    editor.setValue('x = 1\nprint(x)');
    expect(text()).toBe('x = 1\nprint(x)');
    expect(view.state.selection.main.head).toBe(0);
  });
  it('tells listeners about typing and edits, not about setValue', () => {
    let calls = 0;
    editor.onInput(() => calls++);
    editor.setValue('x');
    expect(calls).toBe(0);
    editor.insertContent('y');
    expect(calls).toBe(1);
    select(0, 1);
    editor.applyTool('indent');
    expect(calls).toBe(2);
    key('Tab');
    expect(calls).toBe(3);
  });
  it('does not let Undo take back the loading of the saved answer', () => {
    editor.setValue('saved answer');
    expect(editor.command('undo')).toBe(false);
    expect(text()).toBe('saved answer');
  });
  it('has the textarea\'s name, description and no browser help that would change the code', () => {
    const dom = view.contentDOM;
    expect(dom.getAttribute('aria-label')).toBe('Python code');
    expect(dom.getAttribute('aria-describedby')).toBe('editor-help');
    for (const [name, value] of [['spellcheck', 'false'], ['autocorrect', 'off'], ['autocapitalize', 'off'], ['autocomplete', 'off'], ['translate', 'no']]) expect(dom.getAttribute(name), name).toBe(value);
  });
  it('removes invisible characters from what is pasted or dropped, and from the Use button\'s text', () => {
    const filters = view.state.facet(EditorView.clipboardInputFilter);
    expect(filters.reduce((t: string, f: (t: string, s: EditorState) => string) => f(t, view.state), 'a\u200bb\ufeffc')).toBe('abc');
    editor.insertContent('x\u200b = 1');
    expect(text()).toBe('x = 1');
  });
});

describe('CmEditor keys', () => {
  it('Tab does not move the focus: it puts four spaces at the caret (here the start)', () => {
    editor.setValue('one\ntwo\nthree');
    expect(key('Tab').defaultPrevented).toBe(true);
    expect(text()).toBe('    one\ntwo\nthree');
  });
  it('Tab at a caret puts four spaces there', () => {
    editor.setValue('x');
    select(1);
    key('Tab');
    expect(text()).toBe('x    ');
  });
  it('Tab with part of two lines selected indents both lines', () => {
    editor.setValue('one\ntwo\nthree');
    select(0, 7);
    key('Tab');
    expect(text()).toBe('    one\n    two\nthree');
  });
  it('Shift+Tab de-indents the line, or the selected lines', () => {
    editor.setValue('    a\n        b\nc');
    select(0, 14);
    key('Tab', { shiftKey: true });
    expect(text()).toBe('a\n    b\nc');
  });
  it('Escape then Tab leaves the editor (the key is left to the browser) and changes nothing; the next Tab indents again', () => {
    editor.setValue('x');
    select(1);
    key('Escape');
    const leaving = key('Tab');
    expect(leaving.defaultPrevented).toBe(false);
    expect(text()).toBe('x');
    expect(key('Tab').defaultPrevented).toBe(true);
    expect(text()).toBe('x    ');
  });
  it('Escape then Shift+Tab leaves too, and another key in between cancels the Escape', () => {
    editor.setValue('    x');
    select(5);
    key('Escape');
    expect(key('Tab', { shiftKey: true }).defaultPrevented).toBe(false);
    expect(text()).toBe('    x');
    key('Escape');
    key('a');
    expect(key('Tab', { shiftKey: true }).defaultPrevented).toBe(true);
    expect(text()).toBe('x');
  });
  it('Enter keeps the indentation, and indents after a colon', () => {
    editor.setValue('if x:');
    select(5);
    key('Enter');
    expect(text()).toBe('if x:\n    ');
    expect(view.state.selection.main.head).toBe(10);
  });
  it('Enter at the very start of the text does not take the indentation of a later line', () => {
    editor.setValue('\n    x = 1');
    key('Enter');
    expect(text()).toBe('\n\n    x = 1');
  });
  it('Enter replaces a selection', () => {
    editor.setValue('abcdef');
    select(1, 4);
    key('Enter');
    expect(text()).toBe('a\nef');
  });
  it('Backspace over indentation removes four spaces; elsewhere it is left to the editor', () => {
    editor.setValue('        x');
    select(8);
    expect(key('Backspace').defaultPrevented).toBe(true);
    expect(text()).toBe('    x');
    select(5);
    expect(key('Backspace').defaultPrevented).toBe(false);
  });
  it('Ctrl+/ and Cmd+/ toggle the comment, also with Shift (keyboards that need it to type a /)', () => {
    editor.setValue('a\nb');
    select(0, 3);
    key('/', { ctrlKey: true });
    expect(text()).toBe('# a\n# b');
    key('/', { metaKey: true });
    expect(text()).toBe('a\nb');
    key('/', { ctrlKey: true, shiftKey: true });
    expect(text()).toBe('# a\n# b');
  });
  it('Shift+Enter and Ctrl+Enter run the code', () => {
    const run = vi.fn();
    document.getElementById('btn-run')!.addEventListener('click', run);
    key('Enter', { shiftKey: true });
    key('Enter', { ctrlKey: true });
    key('Enter', { metaKey: true });
    expect(run).toHaveBeenCalledTimes(3);
  });
});

describe('CmEditor tools and commands', () => {
  it('applies an edit tool as one change, so Undo takes it back in one step, and keeps the lines selected', () => {
    editor.setValue('a\nb');
    select(0, 3);
    editor.applyTool('indent');
    expect(text()).toBe('    a\n    b');
    expect([view.state.selection.main.from, view.state.selection.main.to]).toEqual([0, 11]);
    expect(editor.command('undo')).toBe(true);
    expect(text()).toBe('a\nb');
    expect(editor.command('redo')).toBe(true);
    expect(text()).toBe('    a\n    b');
  });
  it('selects all', () => {
    editor.setValue('abc');
    expect(editor.command('selectAll')).toBe(true);
    expect([view.state.selection.main.from, view.state.selection.main.to]).toEqual([0, 3]);
  });
  it('cuts and copies with the browser\'s commands, and says if it would not; nothing selected is not a refusal', () => {
    editor.setValue('abc');
    (document as any).execCommand = () => false;
    expect(editor.command('copy')).toBe(true); // nothing selected
    select(0, 2);
    expect(editor.command('copy')).toBe(false);
    (document as any).execCommand = (name: string) => name === 'copy';
    expect(editor.command('copy')).toBe(true);
    expect(editor.command('cut')).toBe(false);
  });
  it('pastes from the clipboard with invisible characters removed, and says when the browser will not let it', async () => {
    editor.setValue('a');
    select(1);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: () => Promise.resolve('b\u200bc') } });
    expect(await editor.pasteFromClipboard()).toBe(true);
    expect(text()).toBe('abc');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: () => Promise.reject(new DOMException('no', 'NotAllowedError')) } });
    expect(await editor.pasteFromClipboard()).toBe(false);
    expect(text()).toBe('abc');
  });
});

describe('CmEditor read-only, inert and plain', () => {
  it('changes nothing when read-only: keys, tools, the Use button and the clipboard', async () => {
    editor.setValue('    x');
    select(5);
    editor.setReadOnly(true);
    expect(editor.isReadOnly).toBe(true);
    key('Enter');
    key('Tab');
    key('Backspace');
    editor.applyTool('dedent');
    editor.insertContent('zzz');
    expect(await editor.pasteFromClipboard()).toBe(false);
    expect(text()).toBe('    x');
    editor.setReadOnly(false);
    expect(editor.isReadOnly).toBe(false);
  });
  it('lets a read-only editor copy and select all, but not cut or undo', () => {
    editor.setValue('abc');
    editor.setReadOnly(true);
    (document as any).execCommand = () => true;
    expect(editor.command('selectAll')).toBe(true);
    expect(editor.command('copy')).toBe(true);
    expect(editor.command('cut')).toBe(false);
    expect(editor.command('undo')).toBe(false);
  });
  it('can be switched off (inert) while an earlier version is shown, and on again', () => {
    editor.setInert(true);
    expect(view.dom.hasAttribute('inert')).toBe(true);
    editor.setInert(false);
    expect(view.dom.hasAttribute('inert')).toBe(false);
  });
  it('plain mode takes the syntax language out, and putting it back restores it', () => {
    expect(view.state.facet(language)).not.toBeNull();
    editor.setPlain(true);
    expect(view.state.facet(language)).toBeNull();
    expect(document.body.classList.contains('plain-editor')).toBe(true);
    editor.setPlain(false);
    expect(view.state.facet(language)).not.toBeNull();
    expect(document.body.classList.contains('plain-editor')).toBe(false);
  });
});
