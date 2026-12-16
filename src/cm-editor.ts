import { Annotation, Compartment, EditorState, Prec, Transaction } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, placeholder } from '@codemirror/view';
import { history, historyKeymap, redo, selectAll, undo } from '@codemirror/commands';
import { HighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { python } from '@codemirror/lang-python';
import { tags as t } from '@lezer/highlight';
import { cleanPaste } from './paste';
import { PanelLayout } from './layout';
import { INDENT, applyTool, type Tool } from './edit-tools';
import { indentBackspaceRange, newlineWithIndent } from './indent';
import type { CodeEditor } from './code-editor';

// The code editor built on CodeMirror 6 (docs/EDITOR.md): the text a student sees is the editor's own document, so there is no second layer to keep in step with a
// transparent textarea. It gives what the textarea editor gives (the same Tab, Shift+Tab, Ctrl+/, Enter and Backspace rules, paste cleaning, read-only, plain mode, the
// themes) on that footing, with a history that is the editor's own. Chosen with `editor=cm6` in the pad's address.

/** Marks a change the pad made itself (setValue): not typing, so not counted by onInput, and not something Undo should take back. */
const programmatic = Annotation.define<boolean>();

// Colours come from the pad's own variables, so the three themes (dark, light, high contrast) and any change of theme need nothing more.
const padTheme = EditorView.theme({
  '&': { height: '100%', color: 'var(--code-text)', backgroundColor: 'var(--bg-panel)', fontSize: '1em' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font-code)', lineHeight: '1.5', overflow: 'auto' },
  '.cm-content': { padding: '9px 0 15px', caretColor: 'var(--code-text)' },
  '.cm-line': { padding: '0 5px' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--code-text)' },
  '.cm-gutters': {
    backgroundColor: 'var(--bg-panel)',
    color: 'var(--text-line-num)',
    border: 'none',
    borderRight: '1px solid var(--border-color)',
    minWidth: 'calc(2ch + 11px)', // as wide as the textarea editor's line numbers (the hamburger above is as wide as that)
    boxSizing: 'border-box',
  },
  '.cm-lineNumbers .cm-gutterElement': { textAlign: 'right', padding: '0 5px' },
  '.cm-placeholder': { color: 'var(--token-comment)', fontStyle: 'italic', opacity: '0.6' },
});

// The same colours as the textarea editor's highlighter (highlight.ts), by what VS Code calls each kind of word.
const padHighlight = HighlightStyle.define([
  { tag: [t.controlKeyword, t.moduleKeyword, t.keyword], color: 'var(--token-control)' },
  { tag: [t.definitionKeyword, t.operatorKeyword, t.bool, t.null, t.self], color: 'var(--token-keyword)' },
  { tag: [t.function(t.variableName), t.function(t.definition(t.variableName)), t.function(t.propertyName)], color: 'var(--token-function)' },
  { tag: [t.definition(t.className), t.className], color: 'var(--token-type)' },
  { tag: [t.variableName, t.propertyName], color: 'var(--token-variable)' },
  { tag: [t.string, t.special(t.string)], color: 'var(--token-string)' },
  { tag: [t.comment, t.lineComment], color: 'var(--token-comment)', fontStyle: 'italic' },
  { tag: [t.number, t.integer, t.float], color: 'var(--token-number)' },
  { tag: t.meta, color: 'var(--token-decorator)' },
]);

export class CmEditor implements CodeEditor {
  public onRepaired: (() => void) | null = null; // (nothing to repair: the text on show is the document)
  private view: EditorView;
  private readOnlyBox = new Compartment();
  private languageBox = new Compartment();
  private listeners: Array<() => void> = [];
  private layout: PanelLayout;
  private tabLeavesEditor = false;

  constructor(hint = '# write python code here') {
    const wrapper = document.getElementById('code-overlay-wrapper') as HTMLElement;
    const host = document.createElement('div');
    host.id = 'cm-host';
    wrapper.insertBefore(host, document.getElementById('history-panel'));
    document.body.classList.add('uses-cm6'); // (the textarea editor's layers and line numbers are hidden by this)
    // The textarea of the other editor stays in the page but is not used: it is kept out of the way of assistive technology and of the Tab key too.
    const unused = document.getElementById('editing');
    unused?.setAttribute('aria-hidden', 'true');
    unused?.setAttribute('tabindex', '-1');

    this.view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: '',
        extensions: [
          this.readOnlyBox.of(EditorState.readOnly.of(false)),
          this.languageBox.of(this.colours()),
          history(),
          indentUnit.of(INDENT),
          lineNumbers(),
          placeholder(hint),
          padTheme,
          // Invisible characters are taken out of what is pasted or dropped, as the textarea editor does.
          EditorView.clipboardInputFilter.of((text) => cleanPaste(text)),
          // The attributes the textarea had: its name for assistive technology, its description, and no help from the browser that would change the code.
          EditorView.contentAttributes.of({
            'aria-label': 'Python code',
            'aria-describedby': 'editor-help',
            spellcheck: 'false',
            autocapitalize: 'off',
            autocorrect: 'off',
            autocomplete: 'off',
            translate: 'no',
          }),
          Prec.highest(keymap.of(this.keys())),
          keymap.of(historyKeymap),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !update.transactions.every((tr) => tr.annotation(programmatic))) this.listeners.forEach((listener) => listener());
          }),
        ],
      }),
    });

    // Tab leaves the editor only after Escape: anything else you press cancels that, and so does losing focus (as in the textarea editor).
    this.view.contentDOM.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.tabLeavesEditor = true;
      else if (!['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) this.tabLeavesEditor = false;
    }, true);
    this.view.contentDOM.addEventListener('blur', () => { this.tabLeavesEditor = false; });

    this.layout = new PanelLayout(this.view.contentDOM);
  }

  private colours() {
    return [python(), syntaxHighlighting(padHighlight)];
  }

  // The keys: the same rules as the textarea editor (docs/EDITOR.md), from the shared functions.
  private keys() {
    const toggleComment = () => { this.applyTool('toggleComment'); return true; };
    const run = () => { document.getElementById('btn-run')?.click(); return true; };
    return [
      // Tab indents (the lines selected, or four spaces) and Shift+Tab de-indents; Escape then Tab (or Shift+Tab) leaves, so keyboard users are never trapped.
      { key: 'Tab', run: () => this.tab(false) },
      { key: 'Shift-Tab', run: () => this.tab(true) },
      // Ctrl+/ and Cmd+/ comment the lines; the Shift forms are for keyboards that need Shift to type a /.
      { key: 'Ctrl-/', run: toggleComment },
      { key: 'Meta-/', run: toggleComment },
      { key: 'Ctrl-Shift-/', run: toggleComment },
      { key: 'Meta-Shift-/', run: toggleComment },
      { key: 'Shift-Enter', run },
      { key: 'Ctrl-Enter', run },
      { key: 'Meta-Enter', run },
      {
        key: 'Enter',
        run: (view: EditorView) => {
          if (this.isReadOnly) return false;
          const selection = view.state.selection.main;
          const insert = newlineWithIndent(view.state.doc.toString(), selection.from);
          view.dispatch({ changes: { from: selection.from, to: selection.to, insert }, selection: { anchor: selection.from + insert.length }, userEvent: 'input', scrollIntoView: true });
          return true;
        },
      },
      {
        key: 'Backspace',
        run: (view: EditorView) => {
          const selection = view.state.selection.main;
          if (this.isReadOnly || !selection.empty) return false;
          const range = indentBackspaceRange(view.state.doc.toString(), selection.from);
          if (!range) return false;
          view.dispatch({ changes: { from: range.from, to: range.to }, selection: { anchor: range.from }, userEvent: 'delete.backward' });
          return true;
        },
      },
    ];
  }

  private tab(shift: boolean): boolean {
    if (this.tabLeavesEditor) { this.tabLeavesEditor = false; return false; } // (the browser moves the focus)
    if (this.isReadOnly) return false;
    if (shift) this.applyTool('dedent');
    else if (!this.view.state.selection.main.empty) this.applyTool('indent'); // (it never replaces the selection with spaces)
    else this.insert(INDENT);
    return true;
  }

  /** Puts `text` in place of the selection, as typing. */
  private insert(text: string, userEvent = 'input') {
    const selection = this.view.state.selection.main;
    this.view.dispatch({ changes: { from: selection.from, to: selection.to, insert: text }, selection: { anchor: selection.from + text.length }, userEvent, scrollIntoView: true });
  }

  get isReadOnly(): boolean {
    return this.view.state.readOnly;
  }

  getValue(): string {
    return this.view.state.doc.toString();
  }

  setValue(text: string) {
    this.view.dispatch({ changes: { from: 0, to: this.view.state.doc.length, insert: text }, annotations: [programmatic.of(true), Transaction.addToHistory.of(false)], selection: { anchor: 0 } });
  }

  setReadOnly(readOnly: boolean) {
    this.view.dispatch({ effects: this.readOnlyBox.reconfigure(EditorState.readOnly.of(readOnly)) });
  }

  insertContent(content: string) {
    if (this.isReadOnly) return;
    this.insert(cleanPaste(content));
    this.view.focus();
  }

  revealOutput(): boolean {
    return this.layout.revealOutput();
  }

  applyTool(tool: Tool) {
    if (this.isReadOnly) return;
    const doc = this.view.state.doc.toString();
    const selection = this.view.state.selection.main;
    const change = applyTool(tool, doc, selection.from, selection.to);
    if (!change) return;
    this.view.dispatch({
      changes: { from: change.from, to: change.to, insert: change.replacement },
      selection: { anchor: change.selStart, head: change.selEnd },
      userEvent: 'input',
      scrollIntoView: true,
    });
    this.view.focus();
  }

  command(name: 'cut' | 'copy' | 'undo' | 'redo' | 'selectAll'): boolean {
    if (this.isReadOnly && name !== 'copy' && name !== 'selectAll') return false;
    this.view.focus();
    switch (name) {
      case 'undo': return undo(this.view);
      case 'redo': return redo(this.view);
      case 'selectAll': return selectAll(this.view);
      default: {
        if (this.view.state.selection.main.empty) return true; // nothing selected: nothing to do, not a refusal
        try {
          return typeof document.execCommand === 'function' && document.execCommand(name, false);
        } catch {
          return false;
        }
      }
    }
  }

  async pasteFromClipboard(): Promise<boolean> {
    if (this.isReadOnly) return false;
    try {
      const text = cleanPaste(await navigator.clipboard.readText());
      this.view.focus();
      if (text) this.insert(text, 'input.paste');
      return true;
    } catch {
      return false;
    }
  }

  setPlain(plain: boolean) {
    document.body.classList.toggle('plain-editor', plain);
    this.view.dispatch({ effects: this.languageBox.reconfigure(plain ? [] : this.colours()) });
  }

  onInput(listener: () => void) {
    this.listeners.push(listener);
  }

  setInert(inert: boolean) {
    this.view.dom.toggleAttribute('inert', inert);
  }
}
