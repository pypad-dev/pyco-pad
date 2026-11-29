// Edit tools for the code: indent, de-indent and comment the lines a selection touches. Pure functions on the text, so they are tested without a page;
// the editor applies the change (editor.ts) and the toolbar menu and the keyboard offer them (edit-menu.ts, editor.ts).

export type Tool = 'indent' | 'dedent' | 'comment' | 'uncomment' | 'toggleComment';

export const INDENT = '    ';
const COMMENT = '# ';

/** Where a line starts: the position after the newline before `index`, or 0. (`lastIndexOf('\n', -1)` would look at index 0, so the first line needs its own case.) */
export function lineStart(text: string, index: number): number {
  return index <= 0 ? 0 : text.lastIndexOf('\n', index - 1) + 1;
}

/**
 * The lines a selection touches, from the start of the first to the end of the last. A selection that ends right after a newline does not touch
 * the line after it. With no selection (a caret) it is the caret's line.
 */
export function lineRange(text: string, selStart: number, selEnd: number): { from: number; to: number } {
  const from = lineStart(text, selStart);
  const end = selEnd > selStart && text[selEnd - 1] === '\n' ? selEnd - 1 : selEnd;
  const newline = text.indexOf('\n', end);
  return { from, to: newline === -1 ? text.length : newline };
}

/** The text to put in place of the range [from, to), and the selection to show afterwards (in the whole text once it is replaced). */
export interface Change {
  from: number;
  to: number;
  replacement: string;
  selStart: number;
  selEnd: number;
}

interface LineEdit {
  /** Column of the change in the line. */
  col: number;
  remove: number;
  insert: string;
}

const blank = (line: string) => line.trim() === '';
const indentOf = (line: string) => /^[ \t]*/.exec(line)![0].length;

/** The tools that change each line in place. */
type LineTool = 'indent' | 'dedent' | 'comment' | 'uncomment';

function editFor(tool: LineTool, line: string, commentColumn: number): LineEdit | null {
  switch (tool) {
    case 'indent':
      return blank(line) ? null : { col: 0, remove: 0, insert: INDENT };
    case 'dedent': {
      const remove = line.startsWith('\t') ? 1 : /^ {1,4}/.exec(line)?.[0].length ?? 0;
      return remove ? { col: 0, remove, insert: '' } : null;
    }
    case 'comment':
      return blank(line) ? null : { col: commentColumn, remove: 0, insert: COMMENT };
    case 'uncomment': {
      const match = /^([ \t]*)#( ?)/.exec(line);
      return match ? { col: match[1].length, remove: 1 + match[2].length, insert: '' } : null;
    }
  }
}

const apply = (line: string, edit: LineEdit | null) => (edit ? line.slice(0, edit.col) + edit.insert + line.slice(edit.col + edit.remove) : line);

/** Where a column goes when its line is edited. */
function mapColumn(column: number, edit: LineEdit | null): number {
  if (!edit) return column;
  if (edit.remove === 0) return column >= edit.col ? column + edit.insert.length : column; // typed text pushes what is after it along
  if (column <= edit.col) return column;
  return column >= edit.col + edit.remove ? column - edit.remove + edit.insert.length : edit.col + edit.insert.length;
}

/** Toggle comment takes the comment off when every line that has anything on it is a comment, and puts it on otherwise. */
const allCommented = (lines: string[]) => {
  const used = lines.filter((line) => !blank(line));
  return used.length > 0 && used.every((line) => /^[ \t]*#/.test(line));
};

/**
 * Applies a tool to the lines the selection touches. Comment goes at the smallest indentation of the lines, so they stay lined up and uncomment
 * restores them; blank lines are left alone. Null when nothing would change. A selection is left covering the same lines; a caret stays in its place on its line.
 */
export function applyTool(tool: Tool, text: string, selStart: number, selEnd: number): Change | null {
  const { from, to } = lineRange(text, selStart, selEnd);
  const lines = text.slice(from, to).split('\n');
  const lineTool: LineTool = tool === 'toggleComment' ? (allCommented(lines) ? 'uncomment' : 'comment') : tool;
  const commentColumn = Math.min(...lines.filter((l) => !blank(l)).map(indentOf));
  const edits = lines.map((line) => editFor(lineTool, line, commentColumn));
  if (edits.every((e) => e === null)) return null;

  const replacement = lines.map((line, i) => apply(line, edits[i])).join('\n');
  if (selStart !== selEnd) return { from, to, replacement, selStart: from, selEnd: from + replacement.length };

  // a caret: find its line and column, and put it back at the same place in the edited line
  const before = text.slice(from, selStart).split('\n');
  const index = before.length - 1;
  const newLineStart = from + lines.slice(0, index).reduce((sum, line, i) => sum + apply(line, edits[i]).length + 1, 0);
  const caret = newLineStart + mapColumn(before[index].length, edits[index]);
  return { from, to, replacement, selStart: caret, selEnd: caret };
}
