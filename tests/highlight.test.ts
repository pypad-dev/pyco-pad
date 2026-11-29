import { describe, expect, it } from 'vitest';
import { highlightPython as h } from '../src/highlight';

const tok = (cls: string, s: string) => `<span class="token-${cls}">${s}</span>`;
const plain = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

describe('highlightPython: the scopes VS Code colours', () => {
  it('colours control keywords, numbers and comments', () => {
    expect(h('return 1 # done')).toBe(`${tok('control', 'return')} ${tok('number', '1')} ${tok('comment', '# done')}`);
  });
  it('gives control keywords (if, for, while, return, import, from, try, with, as) one colour', () => {
    for (const word of ['if', 'elif', 'else', 'for', 'while', 'return', 'break', 'continue', 'pass', 'raise', 'try', 'except', 'finally', 'with', 'yield', 'await', 'assert', 'import', 'from', 'as'])
      expect(h(word), word).toBe(tok('control', word));
  });
  it('gives def, class, lambda, the operators written as words, the constants and self the other keyword colour', () => {
    for (const word of ['def', 'class', 'lambda', 'and', 'or', 'not', 'in', 'is', 'del', 'global', 'nonlocal', 'async', 'None', 'True', 'False', 'self'])
      expect(h(word), word).toBe(tok('keyword', word));
  });
  it('colours the name after def as a function, and after class as a class', () => {
    expect(h('def area(w):')).toBe(`${tok('keyword', 'def')} ${tok('function', 'area')}(${tok('variable', 'w')}):`);
    expect(h('class Shape:')).toBe(`${tok('keyword', 'class')} ${tok('type', 'Shape')}:`);
  });
  it('colours a name that is called as a function, with or without space before the bracket, and a name that is not as a variable', () => {
    expect(h('total(x)')).toBe(`${tok('function', 'total')}(${tok('variable', 'x')})`);
    expect(h('total (x)')).toBe(`${tok('function', 'total')} (${tok('variable', 'x')})`);
    expect(h('total')).toBe(tok('variable', 'total'));
  });
  it('colours a method that is called, and the object and parts that are not', () => {
    expect(h('s.upper()')).toBe(`${tok('variable', 's')}.${tok('function', 'upper')}()`);
    expect(h('p.x')).toBe(`${tok('variable', 'p')}.${tok('variable', 'x')}`);
  });
  it('colours the built-in types as types and the built-in functions as functions, called or not', () => {
    for (const name of ['int', 'str', 'list', 'dict', 'range', 'enumerate', 'zip']) expect(h(name), name).toBe(tok('type', name));
    expect(h('int(x)')).toBe(`${tok('type', 'int')}(${tok('variable', 'x')})`);
    for (const name of ['print', 'len', 'input', 'sorted', 'sum']) expect(h(name), name).toBe(tok('function', name));
    expect(h('print("hi")')).toBe(`${tok('function', 'print')}(${tok('string', '"hi"')})`);
  });
  it('does not let a name after def or class carry over to the next name', () => {
    expect(h('def f(x, y):')).toBe(`${tok('keyword', 'def')} ${tok('function', 'f')}(${tok('variable', 'x')}, ${tok('variable', 'y')}):`);
  });
  it('colours a decorator', () => {
    expect(h('@cache\nasync def f(): await g()')).toContain(tok('decorator', '@cache'));
    expect(h('await g()')).toContain(tok('control', 'await'));
    expect(h('async def f(): pass')).toContain(tok('keyword', 'async'));
  });
});

describe('highlightPython: strings, numbers, comments', () => {
  it('keeps a triple-quoted string together across lines', () => {
    expect(h('"""if x\nreturn"""')).toBe(tok('string', '"""if x\nreturn"""'));
  });
  it('stops an unclosed quote at the end of the line', () => {
    const out = h("x = 'abc\nif y: pass");
    expect(out).toContain(tok('string', "'abc"));
    expect(out).toContain(tok('control', 'if'));
  });
  it('does not treat # inside a string as a comment', () => {
    expect(h('"# no" # yes')).toBe(`${tok('string', '"# no"')} ${tok('comment', '# yes')}`);
  });
  it('handles escaped quotes', () => {
    expect(h('"a\\"b"')).toBe(tok('string', '"a\\"b"'));
  });
  it.each(['3.14', '0xFF', '1e5', '1_000', '2j', '0b101'])('treats %s as one number', (n) => {
    expect(h(n)).toBe(tok('number', n));
  });
  it.each(['r"\\d+"', "b'x'", 'rb"y"', "u'z'"])('recognises the string prefix in %s', (s) => {
    expect(h(s)).toBe(tok('string', s));
  });
});

describe('highlightPython: f-strings', () => {
  it('colours the text of an f-string as a string, and its expressions as code', () => {
    const out = h('f"hi {a+1} {{lit}}"');
    expect(out).toContain(`<span class="token-plain">{${tok('variable', 'a')}+${tok('number', '1')}}</span>`);
    expect(out).toContain('{{lit}}');
  });
  it('colours a call inside an f-string expression as a function', () => {
    expect(h('f"{len(x)}"')).toContain(`{${tok('function', 'len')}(${tok('variable', 'x')})}`);
  });
  it('handles nested braces in an f-string expression', () => {
    expect(h('f"{x:>{w}}"')).toContain(`{${tok('variable', 'x')}:&gt;{${tok('variable', 'w')}}}`);
  });
});

describe('highlightPython: the text itself', () => {
  it('escapes HTML', () => {
    expect(plain(h('a < b & c > d'))).toBe('a < b & c > d');
    expect(h('a < b')).toContain('&lt;');
  });
  it('does not match keywords inside identifiers', () => {
    expect(h('my_if = elif_x + x1')).toBe(`${tok('variable', 'my_if')} = ${tok('variable', 'elif_x')} + ${tok('variable', 'x1')}`);
    expect(h('forward')).toBe(tok('variable', 'forward'));
    expect(h('printer')).toBe(tok('variable', 'printer'));
  });
  it('never loses or adds visible characters', () => {
    const src = 'def f(a, b=2):\n    """doc <b>"""\n    s = f"{a} & {b}" # c\n    return \'x\' + "y\n';
    expect(plain(h(src))).toBe(src);
  });
});
