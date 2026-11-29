// Edit tools for the code: indent, de-indent, comment, uncomment, duplicate, move and delete the lines a selection touches, and tidy the text. Pure functions on the text, so they are tested
// without a page; the editor applies the change (editor.ts) and the toolbar menu offers the four (edit-menu.ts).

export type Tool = 'indent' | 'dedent' | 'comment' | 'uncomment' | 'duplicate' | 'moveUp' | 'moveDown' | 'delete';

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

/** The tools that change each line in place (the others work on the block of lines). */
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

/**
 * Applies a tool to the lines the selection touches. Comment goes at the smallest indentation of the lines, so they stay lined up and uncomment
 * restores them; blank lines are left alone. Null when nothing would change. A selection is left covering the same lines; a caret stays in its place on its line.
 */
export function applyTool(tool: Tool, text: string, selStart: number, selEnd: number): Change | null {
  const { from, to } = lineRange(text, selStart, selEnd);
  if (tool === 'duplicate' || tool === 'moveUp' || tool === 'moveDown' || tool === 'delete') return wholeLines(tool, text, selStart, selEnd, from, to);
  const lines = text.slice(from, to).split('\n');
  const commentColumn = Math.min(...lines.filter((l) => !blank(l)).map(indentOf));
  const edits = lines.map((line) => editFor(tool, line, commentColumn));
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

/** Duplicate, move and delete work on the whole block of lines, with its line breaks. */
function wholeLines(tool: Tool, text: string, selStart: number, selEnd: number, from: number, to: number): Change | null {
  const block = text.slice(from, to);
  const shift = (delta: number): Pick<Change, 'selStart' | 'selEnd'> => ({ selStart: selStart + delta, selEnd: selEnd + delta });
  switch (tool) {
    case 'duplicate': // the copy goes below, and the selection moves to it
      return { from, to, replacement: block + '\n' + block, ...shift(block.length + 1) };
    case 'moveUp': {
      if (from === 0) return null;
      const prevStart = lineStart(text, from - 1);
      const prev = text.slice(prevStart, from - 1);
      return { from: prevStart, to, replacement: block + '\n' + prev, ...shift(-(prev.length + 1)) };
    }
    case 'moveDown': {
      if (to >= text.length) return null;
      const nextEnd = text.indexOf('\n', to + 1);
      const next = text.slice(to + 1, nextEnd === -1 ? text.length : nextEnd);
      return { from, to: to + 1 + next.length, replacement: next + '\n' + block, ...shift(next.length + 1) };
    }
    default: { // delete: the lines and one line break (the one before them if they are the last)
      if (to < text.length) return { from, to: to + 1, replacement: '', selStart: from, selEnd: from };
      const start = from > 0 ? from - 1 : 0;
      return text.length === 0 ? null : { from: start, to, replacement: '', selStart: lineStart(text, start), selEnd: lineStart(text, start) };
    }
  }
}

/** What a character from a web page or a document is replaced with so it is the character Python expects. */
const LOOK_ALIKES: Array<[RegExp, string]> = [
  [/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' '], // spaces that are not a space
  [/[\u2018\u2019\u201a\u201b\u2032]/g, "'"],
  [/[\u201c\u201d\u201e\u201f\u2033]/g, '"'],
  [/[\u2010-\u2015\u2212]/g, '-'], // hyphens, en and em dashes, the minus sign
  [/\u2026/g, '...'],
  [/[\u2028\u2029]/g, '\n'],
  [/[\u00ad\u200b\u200e\u200f\u2060\ufeff]/g, ''], // invisible: soft hyphen, zero-width space, direction marks, joiner-less marks, byte-order mark
];

/**
 * The text with characters that look like ordinary code characters but are not (a non-breaking space, curly quotes, a dash, an ellipsis, invisible marks)
 * replaced by the ones Python reads. `count` is how many characters were changed or removed. The student asks for this; nothing is changed behind their back.
 */
export function fixSpecialCharacters(text: string): { text: string; count: number } {
  let count = 0;
  let out = text;
  for (const [pattern, replacement] of LOOK_ALIKES) out = out.replace(pattern, () => { count++; return replacement; });
  return { text: out, count };
}

/** Leading tabs become four spaces each, and spaces and tabs at the end of a line go. `count` is the lines changed. */
export function tidyWhitespace(text: string): { text: string; count: number } {
  let count = 0;
  const lines = text.split('\n').map((line) => {
    const tidy = line.replace(/^[ \t]*/, (lead) => lead.replace(/\t/g, INDENT)).replace(/[ \t]+$/, '');
    if (tidy !== line) count++;
    return tidy;
  });
  return { text: lines.join('\n'), count };
}

/** The start and end of line number `n` (counting from 1; a number past the end is the last line), or null for an empty text. */
export function lineBounds(text: string, n: number): { start: number; end: number; line: number } | null {
  if (!Number.isFinite(n) || n < 1) return null;
  const lines = text.split('\n');
  const line = Math.min(Math.floor(n), lines.length);
  const start = lines.slice(0, line - 1).reduce((sum, l) => sum + l.length + 1, 0);
  return { start, end: start + lines[line - 1].length, line };
}
