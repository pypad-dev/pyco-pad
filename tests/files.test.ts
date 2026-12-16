import { describe, expect, it } from 'vitest';
import { DEFAULT_NAME, MAX_BYTES, cleanName, filesEnabled, nameSuffix, refuseFile, textOfFile } from '../src/files';

const options = (query: string) => new URLSearchParams(query);

describe('when the CODE bar is on', () => {
  it('is on for a pad that is the whole page, and off in a frame', () => {
    expect(filesEnabled(options(''), true)).toBe(true);
    expect(filesEnabled(options(''), false)).toBe(false);
  });
  it('files=true turns it on in a frame, and files=false turns it off for the whole page', () => {
    expect(filesEnabled(options('files=true'), false)).toBe(true);
    expect(filesEnabled(options('files=false'), true)).toBe(false);
  });
  it('is never on for a pad that holds an answer box, whatever else is asked', () => {
    for (const topLevel of [true, false]) {
      expect(filesEnabled(options('sync=true'), topLevel)).toBe(false);
      expect(filesEnabled(options('sync=true&files=true'), topLevel)).toBe(false);
    }
  });
  it('treats sync=false, and a files value that is neither true nor false, as not said', () => {
    expect(filesEnabled(options('sync=false'), true)).toBe(true);
    expect(filesEnabled(options('files=yes'), true)).toBe(true);
    expect(filesEnabled(options('files=yes'), false)).toBe(false);
  });
});

describe('the name of a file', () => {
  it('adds .py unless the name already ends in .py or .txt, in any case', () => {
    expect(cleanName('hello')).toBe('hello.py');
    expect(cleanName('hello.py')).toBe('hello.py');
    expect(cleanName('notes.txt')).toBe('notes.txt');
    expect(cleanName('HELLO.PY')).toBe('HELLO.PY');
    expect(cleanName('lab1.part2')).toBe('lab1.part2.py'); // (a dot in the name is not an extension)
    expect(cleanName('hello.py.bak')).toBe('hello.py.bak.py');
  });
  it('says what it would add, for the grey .py shown while typing', () => {
    expect(nameSuffix('hello')).toBe('.py');
    expect(nameSuffix('hello.p')).toBe('.py');
    expect(nameSuffix('hello.py')).toBe('');
    expect(nameSuffix('notes.TXT')).toBe('');
    expect(nameSuffix('')).toBe('');
    expect(nameSuffix('  ')).toBe('');
    expect(nameSuffix('///')).toBe('');
  });
  it('is untitled.py when nothing usable was typed', () => {
    for (const typed of ['', '   ', '...', '///', '?*']) expect(cleanName(typed)).toBe(DEFAULT_NAME);
  });
  it('drops a folder and the characters a file name cannot have', () => {
    expect(cleanName('a/b\\c.py')).toBe('abc.py');
    expect(cleanName('my:file?.py')).toBe('myfile.py');
    expect(cleanName('  spaced name .py ')).toBe('spaced name .py');
    expect(cleanName('line\nbreak')).toBe('linebreak.py');
  });
  it('does not start with a dot, and keeps the extension when it is cut short', () => {
    expect(cleanName('.hidden')).toBe('hidden.py');
    const long = cleanName('x'.repeat(300) + '.py');
    expect(long.length).toBe(100);
    expect(long.endsWith('.py')).toBe(true);
  });
});

describe('which files can be opened', () => {
  it('are .py and .txt files, in any case', () => {
    for (const name of ['a.py', 'A.PY', 'notes.txt', 'x.y.py']) expect(refuseFile(name, 10)).toBe('');
  });
  it('are not other files, and not large ones', () => {
    for (const name of ['a.js', 'a.pyc', 'photo.png', 'py', 'a.py.exe']) expect(refuseFile(name, 10)).toMatch(/\.py and \.txt/);
    expect(refuseFile('a.py', MAX_BYTES)).toBe('');
    expect(refuseFile('a.py', MAX_BYTES + 1)).toMatch(/too big/);
  });
});

describe('the text of a file', () => {
  it('has \\n line ends and no byte order mark', () => {
    expect(textOfFile('a\r\nb\rc\n')).toBe('a\nb\nc\n');
    expect(textOfFile('﻿print(1)')).toBe('print(1)');
  });
  it('is null for a file that is not text', () => {
    expect(textOfFile('PK\u0000\u0003')).toBeNull();
  });
  it('keeps an empty file empty', () => {
    expect(textOfFile('')).toBe('');
  });
});
