// @vitest-environment jsdom
// Random programs (quotes, f-strings, braces, backslashes, markers, unicode, invisible characters) through the two places the student's text is
// rewritten: the colour layer drawn over the textarea, and the save format. A fixed seed, so a failure can be repeated.
import { describe, expect, it } from 'vitest';
import { highlightPython } from '../src/highlight';
import { pack, unpack } from '../src/answer-format';

let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const FRAGS = ['"', "'", '"""', "'''", 'f"', "f'", 'rb"', '{', '}', '{{', '}}', '\\', '\\n', '#', '\n', '\n\n', ' ', '    ', '\t', '<', '>', '&', '&amp;', '<b>', 'x', 'print', 'for', 'in', '1', '0x1F', '1e5', '@d', '(', ')', ':', 'é', '😀', ' ', '​', ';', '%s', '{x:{w}}'];
const program = () => Array.from({ length: 1 + Math.floor(rnd() * 25) }, () => pick(FRAGS)).join(pick(['', '', ' ']));
const textOf = (html: string) => new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html').body.textContent;

describe('random programs', () => {
  // (a textarea's value has no \r: the browser turns line endings into \n, as the HTML parser does here)
  it('the colour layer shows exactly the text typed', () => {
    const bad: string[] = [];
    for (let i = 0; i < 5000; i++) { const p = program(); let t; try { t = textOf(highlightPython(p)); } catch (e) { bad.push('THROW ' + JSON.stringify(p)); continue; } if (t !== p) bad.push(JSON.stringify(p) + ' => ' + JSON.stringify(t)); }
    expect(bad).toEqual([]);
  });
  it('code survives pack then unpack', () => {
    const bad: string[] = [];
    for (let i = 0; i < 5000; i++) {
      const code = program(), notes = rnd() < .5 ? program() : '', output = rnd() < .5 ? program() : '';
      const a = unpack(pack({ code, notes, output, stale: false }));
      const want = (notes.trim() || output.trim()) ? code.replace(/\s+$/, '') : code;
      if (a.code.replace(/\r\n?/g, '\n') !== want.replace(/\r\n?/g, '\n')) bad.push(JSON.stringify({ code, notes, output }) + ' => ' + JSON.stringify(a.code));
    }
    expect(bad).toEqual([]);
  });
  it('code that looks like a saved block is not taken for one', () => {
    const code = 'x = 1\n# --- notes ---\n# my plan\n# --- end notes ---';
    expect(unpack(pack({ code, notes: '', output: 'hi', stale: false })).code).toBe(code);
    expect(unpack(pack({ code, notes: 'real', output: 'hi', stale: false }))).toMatchObject({ code, notes: 'real', output: 'hi' });
  });
});
