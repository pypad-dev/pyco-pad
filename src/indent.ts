import { INDENT, lineStart } from './edit-tools';

// The indentation rules for Enter and Backspace, as pure functions on the text, so the textarea editor and the CodeMirror editor behave exactly alike
// (docs/EDITOR.md).

const lineIndent = (text: string, index: number): string => {
  const start = lineStart(text, index);
  let i = start;
  while (i < text.length && (text[i] === ' ' || text[i] === '\t')) i++;
  return text.substring(start, i);
};

/** The position of the bracket that opens the one at `closeIndex`, or null. */
function findMatchingBracket(text: string, closeIndex: number): number | null {
  const closeChar = text[closeIndex];
  const openChar = closeChar === ')' ? '(' : closeChar === ']' ? '[' : '{';
  let depth = 1;
  for (let i = closeIndex - 1; i >= 0; i--) {
    const c = text[i];
    if (c === closeChar) depth++;
    else if (c === openChar) depth--;
    if (depth === 0) return i;
  }
  return null;
}

/** The brackets a line leaves open (outside strings and comments), innermost last. */
function openBrackets(line: string): Array<{ char: string; index: number }> {
  const stack: Array<{ char: string; index: number }> = [];
  let inString = false;
  let stringChar: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inString) {
      if (char === stringChar && line[i - 1] !== '\\') inString = false;
      continue;
    }
    if (char === '"' || char === "'") {
      inString = true;
      stringChar = char;
      continue;
    }
    if (char === '#') break;
    if (['(', '[', '{'].includes(char)) {
      stack.push({ char, index: i });
    } else if ([']', ')', '}'].includes(char) && stack.length > 0) {
      const last = stack[stack.length - 1];
      if ((char === ']' && last.char === '[') || (char === ')' && last.char === '(') || (char === '}' && last.char === '{')) stack.pop();
    }
  }
  return stack;
}

/**
 * What Enter puts at `caret`: a line break and the indentation the new line starts with. It lines up under an open bracket, indents after a colon (from the line the
 * bracket opened on, when the colon follows one), and otherwise keeps the line's own indentation.
 */
export function newlineWithIndent(text: string, caret: number): string {
  const start = lineStart(text, caret);
  const currentLine = text.substring(start, caret);
  const trimmed = currentLine.trimEnd();
  const stack = openBrackets(currentLine);
  const withoutComment = currentLine.split('#')[0].trimEnd();
  let next: string;

  if (stack.length > 0) {
    next = ' '.repeat(stack[stack.length - 1].index + 1);
  } else if (withoutComment.endsWith(':')) {
    const beforeColon = withoutComment.slice(0, -1).trimEnd();
    const last = beforeColon.charAt(beforeColon.length - 1);
    if ([')', ']', '}'].includes(last)) {
      const open = findMatchingBracket(text, start + currentLine.lastIndexOf(last));
      next = (open !== null ? lineIndent(text, open) : lineIndent(text, caret)) + INDENT;
    } else {
      next = lineIndent(text, caret) + INDENT;
    }
  } else if ([')', ']', '}'].includes(trimmed.charAt(trimmed.length - 1))) {
    const last = trimmed.charAt(trimmed.length - 1);
    const open = findMatchingBracket(text, start + currentLine.lastIndexOf(last));
    next = open !== null ? lineIndent(text, open) : lineIndent(text, caret);
  } else {
    next = lineIndent(text, caret);
  }
  return '\n' + next;
}

/**
 * The range Backspace removes when it is over indentation: four spaces before the caret, when only spaces (at least four) lie before it on its line.
 * Null otherwise, where the browser's own Backspace applies.
 */
export function indentBackspaceRange(text: string, caret: number): { from: number; to: number } | null {
  if (caret <= 0) return null;
  const before = text.substring(lineStart(text, caret), caret);
  if (/^\s+$/.test(before) && before.length >= 4 && text.substring(caret - 4, caret) === INDENT) return { from: caret - 4, to: caret };
  return null;
}
