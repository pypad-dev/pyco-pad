import { describe, expect, it } from 'vitest';
import { indentBackspaceRange, newlineWithIndent } from '../src/indent';

const enter = (text: string) => newlineWithIndent(text, text.length);

describe('what Enter puts after the line', () => {
  it('keeps the line\'s own indentation', () => {
    expect(enter('x = 1')).toBe('\n');
    expect(enter('    x = 1')).toBe('\n    ');
    expect(enter('def f():\n        return 1')).toBe('\n        ');
  });
  it('indents after a colon, from the line\'s indentation', () => {
    expect(enter('if x:')).toBe('\n    ');
    expect(enter('def f():\n    if x:')).toBe('\n        ');
    expect(enter('while True:  ')).toBe('\n    ');
  });
  it('ignores a colon in a comment, and brackets in strings and comments', () => {
    expect(enter('x = 1  # note:')).toBe('\n');
    expect(enter('print("(")')).toBe('\n');
    expect(enter('x = 1  # (')).toBe('\n');
  });
  it('lines up under an open bracket', () => {
    expect(enter('foo(a, ')).toBe('\n' + ' '.repeat(4)); // (the bracket is at 3: one column after it)
    expect(enter('x = [1,')).toBe('\n' + ' '.repeat(5));
    expect(enter('    call(first,')).toBe('\n' + ' '.repeat(9));
  });
  it('after a line that closes a bracket opened earlier, takes the indentation of the line it opened on', () => {
    expect(enter('x = foo(\n    a,\n    b)')).toBe('\n');
    expect(enter('def f():\n    y = foo(\n        a)')).toBe('\n    ');
  });
  it('after a colon that follows a closed bracket, indents from the line the bracket opened on', () => {
    expect(enter('if (a and\n        b):')).toBe('\n    ');
    expect(enter('def f():\n    if (a and\n            b):')).toBe('\n        ');
  });
  it('uses the text before the caret only, wherever the caret is', () => {
    expect(newlineWithIndent('if x:\n    y', 5)).toBe('\n    ');
    expect(newlineWithIndent('    ab', 5)).toBe('\n    ');
  });
  it('does not take the indentation of a later line at the very start of the text', () => {
    expect(newlineWithIndent('\n    x = 1', 0)).toBe('\n');
    expect(newlineWithIndent('', 0)).toBe('\n');
  });
});

describe('Backspace over indentation', () => {
  it('removes four spaces when only spaces (four or more) are before the caret on the line', () => {
    expect(indentBackspaceRange('        ', 8)).toEqual({ from: 4, to: 8 });
    expect(indentBackspaceRange('    ', 4)).toEqual({ from: 0, to: 4 });
    expect(indentBackspaceRange('a\n    ', 6)).toEqual({ from: 2, to: 6 });
    expect(indentBackspaceRange('      x', 6)).toEqual({ from: 2, to: 6 });
  });
  it('leaves the browser\'s own Backspace when there is anything else, or too few spaces', () => {
    expect(indentBackspaceRange('  x', 2)).toBeNull();
    expect(indentBackspaceRange('abc    ', 7)).toBeNull();
    expect(indentBackspaceRange('   ', 3)).toBeNull();
    expect(indentBackspaceRange('x', 1)).toBeNull();
  });
  it('does nothing at the start of the text, and does not treat a tab as spaces', () => {
    expect(indentBackspaceRange('    ', 0)).toBeNull();
    expect(indentBackspaceRange('\t   ', 4)).toBeNull();
  });
});
