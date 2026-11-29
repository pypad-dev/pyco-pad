import { describe, expect, it } from 'vitest';
import { applyTool, fixSpecialCharacters, lineBounds, lineRange, lineStart, tidyWhitespace, type Tool } from '../src/edit-tools';

// Applies a tool the way the editor does (replace the range), and reads the selection from the result.
function run(tool: Tool, text: string, a: number, b = a) {
  const change = applyTool(tool, text, a, b);
  if (!change) return null;
  const after = text.slice(0, change.from) + change.replacement + text.slice(change.to);
  return { text: after, selected: after.slice(change.selStart, change.selEnd), caret: change.selStart === change.selEnd ? change.selStart : null };
}

describe('lines a selection touches', () => {
  it('starts the first line at its beginning, including the first line of the text and after a blank first line', () => {
    expect(lineStart('abc', 0)).toBe(0);
    expect(lineStart('\nabc', 0)).toBe(0); // (not 1: the newline at index 0 ends the line before)
    expect(lineStart('ab\ncd', 4)).toBe(3);
  });
  it('is the caret\'s line when nothing is selected', () => {
    expect(lineRange('a\nbcd\ne', 3, 3)).toEqual({ from: 2, to: 5 });
  });
  it('covers every line the selection reaches', () => {
    expect(lineRange('a\nb\nc\nd', 3, 5)).toEqual({ from: 2, to: 5 });
  });
  it('leaves out the line a selection ends at the very start of', () => {
    expect(lineRange('a\nb\nc', 0, 4)).toEqual({ from: 0, to: 3 }); // a and b (the selection ends right after the newline after b)
    expect(lineRange('a\nb\nc', 0, 3)).toEqual({ from: 0, to: 3 });
  });
});

describe('indent', () => {
  it('adds four spaces to each selected line and selects the same lines', () => {
    const r = run('indent', 'a\nb\nc', 0, 3)!;
    expect(r.text).toBe('    a\n    b\nc');
    expect(r.selected).toBe('    a\n    b');
  });
  it('leaves blank lines alone, so no invisible trailing spaces appear', () => {
    expect(run('indent', 'a\n\nb\n  \nc', 0, 9)!.text).toBe('    a\n\n    b\n  \n    c');
  });
  it('indents the caret\'s line and keeps the caret in its place on it', () => {
    const r = run('indent', 'x = 1\nprint(x)', 9)!;
    expect(r.text).toBe('x = 1\n    print(x)');
    expect(r.caret).toBe(13);
  });
  it('moves a caret at the start of a line after the new indentation', () => {
    expect(run('indent', 'a\nb', 2)!.caret).toBe(6);
  });
  it('does nothing to a blank line', () => {
    expect(run('indent', 'a\n\nb', 2)).toBeNull();
  });
});

describe('de-indent', () => {
  it('removes up to four spaces, or one tab, from each selected line', () => {
    expect(run('dedent', '        a\n  b\n\tc\nd', 0, 17)!.text).toBe('    a\nb\nc\nd');
  });
  it('removes only the spaces there are, never other text', () => {
    expect(run('dedent', '  x', 0)!.text).toBe('x');
    expect(run('dedent', ' \tx', 0)!.text).toBe('\tx');
  });
  it('does nothing when no selected line is indented', () => {
    expect(run('dedent', 'a\nb', 0, 3)).toBeNull();
  });
  it('keeps a caret in the same place in the line, or at its start if it was in the removed part', () => {
    expect(run('dedent', '        ab', 10)!.caret).toBe(6);
    expect(run('dedent', '        ab', 2)!.caret).toBe(0);
  });
  it('turns a line of only spaces into an empty line', () => {
    expect(run('dedent', 'a\n    \nb', 2, 6)!.text).toBe('a\n\nb');
  });
});

describe('comment', () => {
  it('puts "# " at the smallest indentation of the selected lines, so they stay lined up', () => {
    expect(run('comment', 'if x:\n    a\n        b', 0, 19)!.text).toBe('# if x:\n#     a\n#         b');
    expect(run('comment', '    a\n        b', 0, 13)!.text).toBe('    # a\n    #     b');
  });
  it('leaves blank lines alone', () => {
    expect(run('comment', 'a\n\nb', 0, 4)!.text).toBe('# a\n\n# b');
  });
  it('comments a line that is already a comment, so a second level can be taken off later', () => {
    expect(run('comment', '# a', 0)!.text).toBe('# # a');
  });
  it('comments the caret\'s line and keeps the caret on the same character', () => {
    const r = run('comment', 'print(x)', 6)!;
    expect(r.text).toBe('# print(x)');
    expect(r.caret).toBe(8);
  });
  it('does nothing to blank lines', () => {
    expect(run('comment', '\n\n', 0, 2)).toBeNull();
  });
});

describe('uncomment', () => {
  it('removes one "# " (or "#") from each commented line, after its indentation', () => {
    expect(run('uncomment', '# a\n    #b\n  #  c', 0, 17)!.text).toBe('a\n    b\n   c');
  });
  it('leaves lines that are not comments alone', () => {
    expect(run('uncomment', '# a\nb', 0, 5)!.text).toBe('a\nb');
  });
  it('removes one level only', () => {
    expect(run('uncomment', '# # a', 0)!.text).toBe('# a');
  });
  it('does nothing when no selected line is a comment', () => {
    expect(run('uncomment', 'a\nb', 0, 3)).toBeNull();
  });
  it('is the opposite of comment: comment then uncomment the same selection gives the text back', () => {
    const code = 'def f(x):\n    if x:\n        return 1\n\n    return 2';
    for (const [a, b] of [[0, code.length], [10, 30], [12, 12], [0, 0]]) {
      const commented = applyTool('comment', code, a, b)!;
      const text = code.slice(0, commented.from) + commented.replacement + code.slice(commented.to);
      expect(text).not.toBe(code);
      const back = applyTool('uncomment', text, commented.selStart, commented.selEnd)!;
      expect(text.slice(0, back.from) + back.replacement + text.slice(back.to)).toBe(code);
    }
  });
  it('and so is indent and de-indent', () => {
    const code = 'a\n  b\nc';
    const indented = applyTool('indent', code, 0, code.length)!;
    const text = code.slice(0, indented.from) + indented.replacement + code.slice(indented.to);
    const back = applyTool('dedent', text, indented.selStart, indented.selEnd)!;
    expect(text.slice(0, back.from) + back.replacement + text.slice(back.to)).toBe(code);
  });
});

describe('duplicate line', () => {
  it('puts a copy of the selected lines below them and moves the selection to the copy', () => {
    const r = run('duplicate', 'a\nb\nc', 2, 3)!;
    expect(r.text).toBe('a\nb\nb\nc');
    expect(r.selected).toBe('b');
  });
  it('duplicates several lines as a block', () => {
    expect(run('duplicate', 'a\nb\nc', 0, 3)!.text).toBe('a\nb\na\nb\nc');
  });
  it('moves a caret to the same place in the copy', () => {
    const r = run('duplicate', 'ab\ncd', 1)!;
    expect(r.text).toBe('ab\nab\ncd');
    expect(r.caret).toBe(4);
  });
  it('works on the last line, which has no newline after it', () => {
    expect(run('duplicate', 'a\nb', 3)!.text).toBe('a\nb\nb');
  });
});

describe('move line', () => {
  it('moves the selected lines up past the line above, and keeps them selected', () => {
    const r = run('moveUp', 'a\nb\nc', 2, 3)!;
    expect(r.text).toBe('b\na\nc');
    expect(r.selected).toBe('b');
  });
  it('moves them down past the line below', () => {
    const r = run('moveDown', 'a\nb\nc', 0, 1)!;
    expect(r.text).toBe('b\na\nc');
    expect(r.selected).toBe('a');
  });
  it('moves a block of lines as one', () => {
    expect(run('moveDown', 'a\nb\nc\nd', 0, 3)!.text).toBe('c\na\nb\nd');
    expect(run('moveUp', 'a\nb\nc\nd', 4, 7)!.text).toBe('a\nc\nd\nb'); // (c and d, selected, go above b)
  });
  it('keeps a caret on the same character of the line that moved', () => {
    expect(run('moveUp', 'ab\ncd', 4)!.caret).toBe(1);
    expect(run('moveDown', 'ab\ncd', 1)!.caret).toBe(4);
  });
  it('does nothing at the top or the bottom', () => {
    expect(run('moveUp', 'a\nb', 0)).toBeNull();
    expect(run('moveDown', 'a\nb', 3)).toBeNull();
  });
  it('is undone by moving back', () => {
    const code = 'a\n  b\n\nc';
    const down = applyTool('moveDown', code, 2, 5)!;
    const text = code.slice(0, down.from) + down.replacement + code.slice(down.to);
    const up = applyTool('moveUp', text, down.selStart, down.selEnd)!;
    expect(text.slice(0, up.from) + up.replacement + text.slice(up.to)).toBe(code);
  });
});

describe('delete line', () => {
  it('removes the lines and their line break', () => {
    expect(run('delete', 'a\nb\nc', 2)!.text).toBe('a\nc');
    expect(run('delete', 'a\nb\nc', 0, 3)!.text).toBe('c');
  });
  it('removes the last line with the break before it, so no empty line is left behind', () => {
    expect(run('delete', 'a\nb\nc', 5)!.text).toBe('a\nb');
  });
  it('empties a text of one line, and does nothing to an empty text', () => {
    expect(run('delete', 'only', 2)!.text).toBe('');
    expect(run('delete', '', 0)).toBeNull();
  });
  it('puts the caret at the start of the line that took its place', () => {
    expect(run('delete', 'a\nbcd\nef', 3)!.caret).toBe(2);
  });
});

describe('fix special characters', () => {
  it('turns a non-breaking space and other odd spaces into a space', () => {
    expect(fixSpecialCharacters('if\u00a0x:\n\u00a0\u00a0\u00a0\u00a0y\u2003=\u30001')).toEqual({ text: 'if x:\n    y = 1', count: 7 });
  });
  it('turns curly quotes into straight ones', () => {
    expect(fixSpecialCharacters('print(\u201chi\u201d, \u2018a\u2019)')).toEqual({ text: 'print("hi", \'a\')', count: 4 });
  });
  it('turns dashes and the minus sign into a hyphen, and an ellipsis into three dots', () => {
    expect(fixSpecialCharacters('5 \u2013 3 \u2014 2 \u2212 1 \u2026')).toEqual({ text: '5 - 3 - 2 - 1 ...', count: 4 });
  });
  it('removes invisible characters', () => {
    expect(fixSpecialCharacters('pri\u200bnt\ufeff("x")')).toEqual({ text: 'print("x")', count: 2 });
  });
  it('changes nothing, and says so, when there is nothing to fix; accents and emoji stay', () => {
    const text = 'print("caf\u00e9 \ud83d\ude00")';
    expect(fixSpecialCharacters(text)).toEqual({ text, count: 0 });
  });
});

describe('tidy whitespace', () => {
  it('turns leading tabs into four spaces each and removes spaces at the end of lines', () => {
    expect(tidyWhitespace('if x:\t\n\tprint(1)  \n\t\tprint(2)')).toEqual({ text: 'if x:\n    print(1)\n        print(2)', count: 3 });
  });
  it('leaves a tab inside a line alone', () => {
    expect(tidyWhitespace('x = "a\tb"')).toEqual({ text: 'x = "a\tb"', count: 0 });
  });
  it('counts only the lines it changed', () => {
    expect(tidyWhitespace('a\nb \nc').count).toBe(1);
  });
});

describe('go to line', () => {
  it('finds the start and end of a line, counting from 1', () => {
    expect(lineBounds('ab\ncde\nf', 2)).toEqual({ start: 3, end: 6, line: 2 });
    expect(lineBounds('ab\ncde\nf', 1)).toEqual({ start: 0, end: 2, line: 1 });
  });
  it('goes to the last line for a number past the end', () => {
    expect(lineBounds('ab\ncde\nf', 99)).toEqual({ start: 7, end: 8, line: 3 });
  });
  it('is nothing for a number that is not a line', () => {
    for (const n of [0, -1, NaN, Infinity]) expect(lineBounds('a', n)).toBeNull();
  });
});

