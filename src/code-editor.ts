import type { Tool } from './edit-tools';

/**
 * What the rest of the pad needs of the code editor, so it can be the textarea editor (editor.ts: a transparent textarea over a coloured layer) or the CodeMirror 6
 * one (cm-editor.ts). Which is used is chosen by the pad's address (`editor=cm6`, docs/EDITOR.md).
 */
export interface CodeEditor {
  readonly isReadOnly: boolean;
  getValue(): string;
  /** Replaces all the text. Does not count as typing: input listeners are not called. */
  setValue(text: string): void;
  setReadOnly(readOnly: boolean): void;
  /** Puts text at the selection (the Use buttons), as typing. */
  insertContent(content: string): void;
  /** Shows the output panel if it was closed; true when it had to. */
  revealOutput(): boolean;
  /** Indent, de-indent or comment the lines the selection touches (edit-tools.ts). */
  applyTool(tool: Tool): void;
  /** The browser's own Cut, Copy, Undo, Redo and Select all, for a button. Says whether the browser did it. */
  command(name: 'cut' | 'copy' | 'undo' | 'redo' | 'selectAll'): boolean;
  /** Pastes from the clipboard as Ctrl+V does; false when the browser would not let a page read it. */
  pasteFromClipboard(): Promise<boolean>;
  /** No syntax colours. */
  setPlain(plain: boolean): void;
  /** Calls `listener` after each change made by typing or an edit (not by setValue). */
  onInput(listener: () => void): void;
  /** Switches the code box off (no focus, no typing) while an earlier version is shown over it. */
  setInert(inert: boolean): void;
  /** Called when the display had to be repaired to match the text (the textarea editor can drift; the CodeMirror one cannot). */
  onRepaired: (() => void) | null;
}
