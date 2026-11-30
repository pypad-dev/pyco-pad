import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MSG, SIZING } from '../src/protocol';
import { DEFAULT_FONT_SIZE_PT } from '../src/font-size';

// The scripts a question page loads are written in TypeScript (src/host/) and import the protocol, so a message that is not in it does not compile. These tests keep the rest honest:
// nothing writes a message name out by hand, each script uses the messages it is for, and the pad posts to its page only through postToPage.
const names = Object.values(MSG) as string[];
const source = (dir: string, file: string) => readFileSync(join(dir, file), 'utf8');
const sourcesIn = (dir: string, skip: (f: string) => boolean = () => false) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts') && !skip(f)).map((f) => [f, source(dir, f)] as const);

// What each script is for, as far as messages go (the keys of MSG)
const USES: Record<string, string[]> = {
  'quiz.ts': ['PYCOPAD_OUTPUT', 'PYCOPAD_CONTEXT_REQUEST', 'PYCOPAD_CONTEXT', 'PYCOPAD_THEME', 'SYNC_HEIGHT'],
  'toggle-plugin.ts': ['SYNC_HEIGHT', 'LOAD_CONTENT'],
  'pycopad.ts': ['SYNC_HEIGHT', 'LOAD_CONTENT'],
  'pre-decorator.ts': ['INSERT_CONTENT'],
  'setup.ts': ['PYCOPAD_SETUP', 'PYCOPAD_OUTPUT', 'SYNC_HEIGHT'],
};

describe('the scripts and the protocol', () => {
  for (const [file, expected] of Object.entries(USES)) {
    it(`${file} uses the messages it is for, by name from the protocol`, () => {
      const text = source('src/host', file);
      for (const key of expected) expect(text.includes(`MSG.${key}`), `${file}: ${key}`).toBe(true);
    });
  }

  it('has no script that writes a message name out by hand', () => {
    for (const [file, text] of sourcesIn('src/host')) {
      for (const name of names) expect(new RegExp(`['"\`]${name}['"\`]`).test(text), `${file}: '${name}'`).toBe(false);
    }
  });

  it('has no message name that nothing uses', () => {
    const everything = sourcesIn('src', (f) => f.endsWith('protocol.ts')).map(([, text]) => text);
    for (const key of Object.keys(MSG)) expect(everything.some((text) => text.includes(`MSG.${key}`)), key).toBe(true);
  });

  it('has each name equal to its key', () => {
    for (const [key, value] of Object.entries(MSG)) expect(value).toBe(key);
  });
});

describe('where the pad posts', () => {
  it('posts to the page only through postToPage, so a message that is not in the protocol does not compile', () => {
    for (const [file, text] of sourcesIn('src', (f) => f.endsWith('protocol.ts') || f.startsWith('kernel') || f.startsWith('host'))) {
      expect(/(?:parent|top)\.postMessage\(/.test(text), file).toBe(false);
    }
  });
});

describe('the numbers both sides use', () => {
  it('starts from the font size the pad starts with', () => {
    expect(SIZING.fontPt).toBe(DEFAULT_FONT_SIZE_PT);
  });
});
