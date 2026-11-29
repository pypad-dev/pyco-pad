import { describe, expect, it } from 'vitest';
import { applyTool, lineRange, lineStart, type Tool } from '../src/edit-tools';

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

describe('toggle comment', () => {
  it('comments lines when any line with something on it is not a comment', () => {
    expect(run('toggleComment', 'a\n# b\nc', 0, 7)!.text).toBe('# a\n# # b\n# c');
  });
  it('takes the comment off when every line with something on it is a comment, and blank lines do not count', () => {
    expect(run('toggleComment', '# a\n\n    # b', 0, 12)!.text).toBe('a\n\n    b');
  });
  it('toggles twice back to the original', () => {
    const code = 'def f(x):\n    return x\n\nprint(f(1))';
    const once = applyTool('toggleComment', code, 0, code.length)!;
    const text = code.slice(0, once.from) + once.replacement + code.slice(once.to);
    expect(text).toBe('# def f(x):\n#     return x\n\n# print(f(1))');
    const twice = applyTool('toggleComment', text, once.selStart, once.selEnd)!;
    expect(text.slice(0, twice.from) + twice.replacement + text.slice(twice.to)).toBe(code);
  });
  it('works on the caret\'s line, keeping the caret on the same character', () => {
    const on = run('toggleComment', 'print(x)', 6)!;
    expect(on.text).toBe('# print(x)');
    expect(on.caret).toBe(8);
    const off = run('toggleComment', '# print(x)', 8)!;
    expect(off.text).toBe('print(x)');
    expect(off.caret).toBe(6);
  });
  it('does nothing to blank lines', () => {
    expect(run('toggleComment', '\n  \n', 0, 4)).toBeNull();
  });
});

