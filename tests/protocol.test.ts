import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MSG, SIZING } from '../src/protocol';
import { DEFAULT_FONT_SIZE_PT } from '../src/font-size';

// The scripts a question page loads (public/*.js) are plain JavaScript and write the message names out; the pad's side is src/protocol.ts. These tests are what keeps the two
// the same until the scripts import the protocol themselves.
const names = Object.values(MSG) as string[];
const script = (file: string) => readFileSync(join('public', file), 'utf8');

/** The message names a script mentions as a `type` (compared, or in a message it sends). */
const namesIn = (source: string) => [...source.matchAll(/type\s*(?:===|!==|==|!=|:)\s*'([A-Z][A-Z_]+)'/g)].map((m) => m[1]);

// What each script is for, as far as messages go
const USES: Record<string, string[]> = {
  'pycopad-mdl-quiz.js': ['PYCOPAD_OUTPUT', 'PYCOPAD_CONTEXT_REQUEST', 'PYCOPAD_CONTEXT', 'PYCOPAD_THEME', 'SYNC_HEIGHT'],
  'lms-toggle-plugin.js': ['SYNC_HEIGHT', 'LOAD_CONTENT'],
  'pycopad.js': ['SYNC_HEIGHT', 'LOAD_CONTENT'],
  'moodle-pre-decorator.js': ['INSERT_CONTENT'],
};

describe('the scripts and the protocol', () => {
  for (const [file, expected] of Object.entries(USES)) {
    it(`${file} uses only messages that the protocol has`, () => {
      for (const name of new Set(namesIn(script(file)))) expect(names, `${file}: ${name}`).toContain(name);
    });
    it(`${file} uses the messages it is for`, () => {
      const used = new Set(namesIn(script(file)));
      for (const name of expected) expect(used.has(name), `${file}: ${name}`).toBe(true);
    });
  }

  it('has no message name that nothing uses (in the pad or in a script)', () => {
    const everything = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && !f.endsWith('protocol.ts')).map((f) => readFileSync(join('src', f), 'utf8'));
    const scripts = Object.keys(USES).map(script);
    for (const key of Object.keys(MSG)) {
      const inPad = everything.some((source) => source.includes(`MSG.${key}`));
      const inScript = scripts.some((source) => source.includes(`'${key}'`));
      expect(inPad || inScript, key).toBe(true);
    }
  });

  it('has each name equal to its key (so the name in a script is the one in the pad)', () => {
    for (const [key, value] of Object.entries(MSG)) expect(value).toBe(key);
  });
});

describe('where the pad posts', () => {
  it('posts to the page only through postToPage, so a message that is not in the protocol does not compile', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && !f.endsWith('protocol.ts') && !f.startsWith('kernel'));
    for (const file of files) {
      const source = readFileSync(join('src', file), 'utf8');
      expect(/(?:parent|top)\.postMessage\(/.test(source), file).toBe(false);
    }
  });
});

describe('the numbers both sides use', () => {
  it('starts from the font size the pad starts with', () => {
    expect(SIZING.fontPt).toBe(DEFAULT_FONT_SIZE_PT);
  });
});
