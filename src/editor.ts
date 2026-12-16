import { highlightPython } from './highlight';
import { cleanPaste } from './paste';
import { PanelLayout } from './layout';
import type { CodeEditor } from './code-editor';
import { INDENT, applyTool, type Tool } from './edit-tools';
import { indentBackspaceRange, newlineWithIndent } from './indent';

// Above this size the colouring is skipped so a huge paste can never stall the page.
const MAX_HIGHLIGHT_CHARS = 200_000;
const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export class Editor implements CodeEditor {
  private editing: HTMLTextAreaElement;
  private highlighting: HTMLElement;
  private highlightingContent: HTMLElement;
  private lineNumbers: HTMLElement;
  private currentLineCount: number = 0;
  private tabLeavesEditor = false;
 private layout: PanelLayout;
  /** The text the colour layer was last drawn from. */
  private rendered = '';
  /** No colours: the textarea shows its own text and the layer is not drawn (a setting; see setPlain). */
  private plain = false;
  /** Called when the layer had to be redrawn because it did not match the text (the page can save what is now shown). */
  public onRepaired: (() => void) | null = null;
  
  constructor(hint?: string) {
    this.editing = document.getElementById('editing') as HTMLTextAreaElement;
    this.highlighting = document.getElementById('highlighting') as HTMLElement;
    this.highlightingContent = document.getElementById('highlighting-content') as HTMLElement;
    this.lineNumbers = document.getElementById('line-numbers') as HTMLElement;
    if (hint) this.editing.placeholder = hint;
    
    this.setupListeners();
    this.layout = new PanelLayout(this.editing);
  }
  
  private setupListeners() {
    this.editing.addEventListener('input', () => {
      this.updateView(this.editing.value);
      this.syncScroll();
    });
    
    this.editing.addEventListener('scroll', () => {
      this.syncScroll();
    });
    
    this.editing.addEventListener('keydown', (e) => this.handleKeyDown(e));
    this.editing.addEventListener('blur', () => { this.tabLeavesEditor = false; });
    // Clicking the gutter or padding focuses the editor; focus never moves on hover.
    // (A click on an earlier version shown over the code is for selecting its text: it must not move the focus to the code box underneath.)
    document.getElementById('custom-editor-container')?.addEventListener('click', (e) => {
      if ((e.target as Element).closest('#history-panel')) return;
      this.editing.focus();
    });
    this.editing.addEventListener('paste', (e) => this.handlePaste(e));

    // The colour layer is what the student reads, drawn from the textarea's text on each input. Anything that changes the text without an input
    // event (the browser putting a form back on Back or Forward, an extension, a translation of the page) leaves the layer showing something else,
    // so it is checked when the page comes back, on focus and key-up, and once a second.
    this.editing.addEventListener('focus', () => this.reconcile());
    this.editing.addEventListener('keyup', () => this.reconcile());
    window.addEventListener('pageshow', () => this.reconcile());
    document.addEventListener('visibilitychange', () => this.reconcile());
    setInterval(() => this.reconcile(), 1000);
  }

  /**
   * Plain mode shows the code as the textarea's own text, with no colour layer to keep in step with it (the page's body class makes the textarea
   * visible and hides the layer). Tab, the edit tools and everything else work the same.
   */
  public setPlain(plain: boolean) {
    this.plain = plain;
    document.body.classList.toggle('plain-editor', plain);
    this.updateView(this.editing.value);
  }

  /** Redraws the layer if it does not show the textarea's text exactly. Returns true if it had to. */
  public reconcile(): boolean {
    if (this.plain) return false;
    const text = this.editing.value;
    const shown = text.endsWith('\n') ? text + ' ' : text;
    if (text === this.rendered && this.highlightingContent.textContent === shown) return false;
    console.warn('The code display did not match the code, so it was redrawn.');
    this.updateView(text);
    this.onRepaired?.();
    return true;
  }
  
  public onInput(listener: () => void) {
    this.editing.addEventListener('input', listener);
  }

  public setInert(inert: boolean) {
    this.editing.toggleAttribute('inert', inert); // (no focus, no typing into the code that is not on show)
  }

  public getValue(): string {
    return this.editing.value;
  }
  
  public setValue(text: string) {
    this.editing.value = text;
    this.updateView(text);
  }
  
  public setReadOnly(readOnly: boolean) {
    this.editing.readOnly = readOnly;
  }
  
  /** Shows the panel in the layout it was last shown in. Returns true if it had been closed. */
  public revealOutput(): boolean {
    return this.layout.revealOutput();
  }

  public get isReadOnly(): boolean {
    return this.editing.readOnly;
  }
  
  public insertContent(content: string) {
    if (this.isReadOnly) return;
    const start = this.editing.selectionStart;
    const end = this.editing.selectionEnd;
    
    this.editing.value = 
      this.editing.value.substring(0, start) + 
      content + 
      this.editing.value.substring(end);
      
    this.editing.selectionStart = this.editing.selectionEnd = start + content.length;
    this.editing.focus();
    
    this.updateView(this.editing.value);
    this.editing.dispatchEvent(new Event('input', { bubbles: true }));
  }
  
  /** Indents, de-indents, comments or uncomments the lines the selection touches (edit-tools.ts). Done as typing, so Undo takes it back in one step. */
  public applyTool(tool: Tool) {
    if (this.isReadOnly) return;
    const change = applyTool(tool, this.editing.value, this.editing.selectionStart, this.editing.selectionEnd);
    if (!change) return;
    this.editing.focus();
    this.editing.setSelectionRange(change.from, change.to);
    if (change.replacement) this.insertTextAtCursor(change.replacement);
    else this.deleteSelectedText();
    this.editing.setSelectionRange(change.selStart, change.selEnd);
  }

  /** The browser's own Cut, Copy, Undo, Redo and Select all, for a button. Each says whether the browser did it. */
  public command(name: 'cut' | 'copy' | 'undo' | 'redo' | 'selectAll'): boolean {
    if (this.isReadOnly && name !== 'copy' && name !== 'selectAll') return false;
    this.editing.focus();
    if ((name === 'cut' || name === 'copy') && this.editing.selectionStart === this.editing.selectionEnd) return true; // nothing selected: nothing to do, not a refusal
    try {
      return typeof document.execCommand === 'function' && document.execCommand(name, false);
    } catch {
      return false;
    }
  }

  /** Pastes from the clipboard as Ctrl+V does (invisible characters removed). A page cannot always read the clipboard: false when the browser would not let it. */
  public async pasteFromClipboard(): Promise<boolean> {
    if (this.isReadOnly) return false;
    try {
      const text = cleanPaste(await navigator.clipboard.readText());
      this.editing.focus();
      if (text) this.insertTextAtCursor(text);
      return true;
    } catch {
      return false;
    }
  }

  private updateView(text: string) {
    this.updateLineNumbers(text);
    this.render(text);
  }

  // Draws the highlight layer from the given text; never throws, so the textarea stays usable.
  private render(text: string) {
    if (this.plain) {
      this.highlightingContent.textContent = '';
      this.rendered = text;
      return;
    }
    let html: string;
    try {
      html = text.length > MAX_HIGHLIGHT_CHARS ? escapeHtml(text) : highlightPython(text);
    } catch (e) {
      console.warn('Highlighting failed, showing plain text:', e);
      html = escapeHtml(text);
    }
    // A trailing newline needs a character after it, or the layer is a line shorter than the textarea.
    this.highlightingContent.innerHTML = text.endsWith('\n') ? html + ' ' : html;
    this.rendered = text;
    this.syncScroll();
  }

  private syncScroll() {
    this.highlighting.scrollTop = this.editing.scrollTop;
    this.highlighting.scrollLeft = this.editing.scrollLeft;
    this.lineNumbers.scrollTop = this.editing.scrollTop;
  }
  
  private updateLineNumbers(text: string) {
    const lines = text.split('\n').length;
    if (lines !== this.currentLineCount) {
      let nums = '';
      for (let i = 1; i <= lines; i++) {
        nums += i + '\n';
      }
      this.lineNumbers.textContent = nums;
      this.currentLineCount = lines;
    }
  }

  // --- SMART TYPING HELPERS ---
  private insertTextAtCursor(text: string) {
    this.editing.focus();
    let done = false;
    try {
      done = typeof document.execCommand === 'function' && document.execCommand('insertText', false, text);
    } catch {
      done = false;
    }
    if (!done) {
      const start = this.editing.selectionStart;
      const end = this.editing.selectionEnd;
      this.editing.setRangeText(text, start, end, 'end');
      this.editing.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  
  private deleteSelectedText() {
    this.editing.focus();
    if (typeof document.execCommand !== 'function' || !document.execCommand('delete', false, '')) {
      const start = this.editing.selectionStart;
      const end = this.editing.selectionEnd;
      this.editing.value = this.editing.value.substring(0, start) + this.editing.value.substring(end);
      this.editing.selectionStart = this.editing.selectionEnd = start;
      this.updateView(this.editing.value);
    }
  }
  
  private handleKeyDown(e: KeyboardEvent) {
    if (this.isReadOnly) return;

    // Tab indents and Shift+Tab de-indents, as in a code editor. So keyboard users are never trapped, Escape then Tab (or Shift+Tab) moves the focus on instead.
    if (e.key === "Escape") { this.tabLeavesEditor = true; return; }
    if (e.key === "Tab" && this.tabLeavesEditor) { this.tabLeavesEditor = false; return; }
    if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) this.tabLeavesEditor = false;

    // Ctrl+/ (Cmd+/ on a Mac) comments the lines, or takes the comment off if they all have one. (Shift may be needed to type / on some keyboards, so it is not checked.)
    if (e.key === "/" && (e.ctrlKey || e.metaKey) && !e.altKey) {
        e.preventDefault();
        this.applyTool('toggleComment');
        return;
    }
    
    const textarea = this.editing;
    const val = textarea.value;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    if (e.key === "Tab") {
        e.preventDefault();
        if (e.shiftKey) this.applyTool('dedent');
        // With text selected, Tab indents the lines the selection touches: it never replaces the selection with spaces
        else if (start !== end) this.applyTool('indent');
        else this.insertTextAtCursor(INDENT);
    }
    else if (e.key === "Backspace") {
        // (with Ctrl, Alt or Cmd held it deletes a word or a line: the browser's, not ours)
        if (start === end && !e.ctrlKey && !e.altKey && !e.metaKey) {
            const range = indentBackspaceRange(val, start);
            if (range) {
                e.preventDefault();
                textarea.selectionStart = range.from;
                textarea.selectionEnd = range.to;
                this.deleteSelectedText();
            }
        }
    }
    else if (e.key === "Enter") {
        if (e.shiftKey || e.ctrlKey || e.metaKey) {
            e.preventDefault();
            document.getElementById('btn-run')?.click();
            return;
        }
        e.preventDefault();
        this.insertTextAtCursor(newlineWithIndent(val, start));
        requestAnimationFrame(() => {
            this.syncScroll();
        });
    }
  }

  private handlePaste(e: ClipboardEvent) {
    if (this.isReadOnly) return;

    // Plain text only: it is what a code editor wants, and it keeps indentation exactly as copied.
    // With no plain text on the clipboard, leave the paste to the browser.
    const raw = e.clipboardData?.getData('text/plain');
    if (!raw) return;
    e.preventDefault();

    const text = cleanPaste(raw);
    if (text) this.insertTextAtCursor(text);
  }
}
