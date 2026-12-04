// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { decode, encode, imageHeight, readHash, readPayload } from '../src/code-image/format';
import { render } from '../src/code-images';
import { LINE_HEIGHT, PADDING, THEME, draw, measureWidth, toLines } from '../src/code-image/render';
import { starterCode } from '../src/code-image/starter';

// What real Python's base64.urlsafe_b64encode gives for this text, with the padding removed: the helper in the pad must agree.
const SAMPLE = 'print("hi")\nfor x in range(3):\n    print(x, "\u00e9")';
const SAMPLE_BASE64 = 'cHJpbnQoImhpIikKZm9yIHggaW4gcmFuZ2UoMyk6CiAgICBwcmludCh4LCAiw6kiKQ';

describe('encoding the code', () => {
  it('matches Python base64url, with no padding', () => {
    expect(encode(SAMPLE)).toBe(SAMPLE_BASE64);
    expect(encode('a')).toBe('YQ');
    expect(encode('ab')).toBe('YWI');
    expect(encode('abc')).toBe('YWJj');
  });
  it('reads back anything it wrote, accents and emoji included', () => {
    for (const text of ['', SAMPLE, 'x = "\u20ac \ud83d\ude00"', '\t\n\n  '])
      expect(decode(encode(text))).toBe(text);
  });
  it('says so when the text cannot be read', () => {
    expect(decode('!!!')).toBeNull();
    expect(decode('_w')).toBeNull(); // a lone invalid UTF-8 byte
  });
});

describe('image height', () => {
  it('is the lines at 22.4px plus 20px above and below, rounded up, in whole numbers the Python helper repeats', () => {
    expect([1, 3, 10, 25].map(imageHeight)).toEqual([63, 108, 264, 600]);
    for (const n of [1, 2, 3, 7, 10, 33]) expect(imageHeight(n)).toBe(Math.ceil(n * LINE_HEIGHT + PADDING * 2 - 1e-9));
  });
});

describe('reading the address', () => {
  it('means "no image" for nothing, or for the pad\'s own forms', () => {
    for (const h of ['', '#', '#c=abc', '#b=abc']) expect(readHash(h)).toBeNull();
  });
  it('reads the code, trimming blank lines at the ends', () => {
    expect(readHash('#' + encode('\n\nx = 1\n'))).toEqual({ ok: true, code: 'x = 1', alt: '' });
  });
  it('reads a description for screen readers', () => {
    expect(readHash('#' + encode('x') + '&alt=A%20loop%20%C3%A9')).toEqual({ ok: true, code: 'x', alt: 'A loop \u00e9' });
  });
  it('rejects what is not an image address', () => {
    expect(readHash('#!!!')).toEqual({ ok: false });
    expect(readHash('#' + encode('x') + '&alt=%E0%A4%A')).toEqual({ ok: false });
    expect(readHash('#' + encode('x') + '&other=1')).toEqual({ ok: false });
  });
});

describe('colouring the code', () => {
  const plain = (lines: ReturnType<typeof toLines>) => lines.map((l) => l.map((s) => s.text).join('')).join('\n');

  it('keeps the text exactly, line by line', () => {
    expect(plain(toLines('x = 1\n\nprint("a < b")'))).toBe('x = 1\n\nprint("a < b")');
    expect(toLines('a\nb\nc')).toHaveLength(3);
  });
  it('colours as the pad does', () => {
    const [line] = toLines('def f(): return "s"  # c');
    const colour = (text: string) => line.find((s) => s.text === text)?.color;
    expect(colour('def')).toBe(THEME.keyword);
    expect(colour('return')).toBe(THEME.control);
    expect(colour('"s"')).toBe(THEME.string);
    expect(colour('# c')).toBe(THEME.comment);
  });
  it('splits a string that runs over several lines, keeping its colour on each', () => {
    const lines = toLines('"""a\nb"""');
    expect(lines).toHaveLength(2);
    expect(lines[0][0].color).toBe(THEME.string);
    expect(lines[1][0].color).toBe(THEME.string);
  });
  it('shows a tab as four spaces', () => {
    expect(plain(toLines('if x:\n\ty'))).toBe('if x:\n    y');
  });
});

function fakeSurface() {
  const calls: Array<[string, string | number, number, number]> = [];
  const ctx: any = {
    font: '', fillStyle: '', textBaseline: '',
    fillRect: (x: number, y: number, w: number, h: number) => calls.push(['rect', ctx.fillStyle, w, h]),
    fillText: (t: string, x: number, y: number) => calls.push([t, ctx.fillStyle, x, y]),
    measureText: (t: string) => ({ width: t.length * 8 }),
  };
  return { ctx, calls };
}

describe('drawing the code', () => {
  it('sizes the image to the longest line, with the padding either side', () => {
    expect(measureWidth(fakeSurface().ctx, toLines('ab\nabcd'))).toBe(4 * 8 + PADDING * 2);
    expect(measureWidth(fakeSurface().ctx, toLines(''))).toBe(PADDING * 2);
  });
  it('fills the background, then writes each piece after the one before, a line lower each time', () => {
    const { ctx, calls } = fakeSurface();
    draw(ctx, toLines('def x:\n1'), 100, imageHeight(2));
    expect(calls[0]).toEqual(['rect', THEME.background, 100, imageHeight(2)]);
    expect(calls.slice(1)).toEqual([
      ['def', THEME.keyword, PADDING, PADDING],
      [' ', THEME.plain, PADDING + 3 * 8, PADDING],
      ['x', THEME.function, PADDING + 4 * 8, PADDING],
      [':', THEME.plain, PADDING + 5 * 8, PADDING],
      ['1', THEME.number, PADDING, PADDING + LINE_HEIGHT],
    ]);
  });
});

describe('the helper the pad opens with', () => {
  const code = starterCode();
  it('carries its own base64, because Skulpt has none', () => {
    expect(code).not.toMatch(/import base64/);
    expect(code).toContain('def base64url(data)');
  });
  it('has an example to try and prints the element to paste, then a note that it needs no iframe', () => {
    expect(code).toContain('for val in range(6)');
    expect(code.indexOf('print(code_image_html(CODE, ALT))')).toBeGreaterThan(0);
    expect(code.indexOf('has no iframe at all')).toBeGreaterThan(code.indexOf('print(code_image_html(CODE, ALT))'));
    expect(code).toContain('print(code_image_iframe(CODE, ALT))');
  });
  // Run in real Python: what it prints must be an element the page reads back to the same code and description.
  const python = (source: string) => { try { return execFileSync('python3', ['-I', '-c', source], { encoding: 'utf8' }).trim(); } catch { return null; } };
  const helperOutput = (code_: string, alt: string) => python(starterCode().replace(/print\("OPTION 1[\s\S]*$/, '') + `print(code_image_html(${JSON.stringify(code_)}, ${JSON.stringify(alt)}))`);
  it('prints both options: the element and an iframe, each on a line of its own with a note under it', () => {
    const out = python(starterCode('https://pad.example/v1.2/code-image'));
    if (out === null) return; // no python3 on this computer
    const lines = out.split('\n');
    expect(lines).toHaveLength(7);
    expect(lines[0]).toContain('OPTION 1');
    expect(lines[1]).toMatch(/^<div data-code-image="[^"]*">[^<]*<\/div>$/);
    expect(lines[2]).toContain('has no iframe at all');
    expect(lines[2]).toContain('code-images.js (about 3 kB, cached with the rest of the folder)');
    expect(lines[2]).toContain('There is no page request per image, so nothing needs caching.');
    expect(lines[3]).toBe('');
    expect(lines[4]).toContain('OPTION 2');
    expect(lines[5]).toMatch(/^<iframe src="https:\/\/pad\.example\/v1\.2\/code-image#[^"]*" title="Code \(image\)" width="100%" height="\d+" style="border:0"><\/iframe>$/);
    expect(lines[6]).toContain('the browser keeps one copy');
  }, 30000);
  it('makes an iframe whose address reads back to the same code and description, at the height the page draws', () => {
    const cases: Array<[string, string]> = [['x = 1', ''], ['\nprint("h\u00e9llo \ud83d\ude00")\n\tif x:\n    y\n\n', 'A loop: "quoted" & <odd>'], ['a\nb\nc', 'one']];
    for (const [source, alt] of cases) {
      const out = python(starterCode('https://pad.example/v1.2/code-image').replace(/print\("OPTION 1[\s\S]*$/, '') + `print(code_image_iframe(${JSON.stringify(source)}, ${JSON.stringify(alt)}))`);
      if (out === null) return;
      const match = /^<iframe src="https:\/\/pad\.example\/v1\.2\/code-image#([^"]*)" title="Code \(image\)" width="100%" height="(\d+)" style="border:0"><\/iframe>$/.exec(out);
      expect(match).not.toBeNull();
      const payload = readPayload(match![1].replace(/&amp;/g, '&'));
      expect(payload).toEqual({ ok: true, code: source.replace(/^\n+|\n+$/g, ''), alt });
      expect(+match![2]).toBe(imageHeight(source.replace(/^\n+|\n+$/g, '').split('\n').length));
    }
  }, 30000);
  it('makes an element that reads back to the same code and description', () => {
    const cases: Array<[string, string]> = [['x = 1', ''], ['\nprint("h\u00e9llo \ud83d\ude00")\n\tif x:\n    y\n\n', 'A loop: "quoted" & <odd>'], ['a', 'one']];
    for (const [source, alt] of cases) {
      const out = helperOutput(source, alt);
      if (out === null) return; // no python3 on this computer
      const match = /^<div data-code-image="([^"]*)">[^<]*<\/div>$/.exec(out);
      expect(match).not.toBeNull();
      const attribute = match![1].replace(/&amp;/g, '&'); // what the browser hands the script
      expect(readPayload(attribute)).toEqual({ ok: true, code: source.replace(/^\n+|\n+$/g, ''), alt });
    }
}, 30000); // (it starts Python itself, which is slow when the other tests are running)
});

describe('drawing the code images of a page', () => {
  beforeEach(() => {
    // jsdom has no canvas: a stub that records nothing is enough to see what the page does with it
    HTMLCanvasElement.prototype.getContext = (() => ({ font: '', measureText: (t: string) => ({ width: t.length * 8 }), scale() {}, fillRect() {}, fillText() {} })) as any;
  });
  const page = (html: string) => { document.body.innerHTML = html; render(); return document.body; };

  it('replaces the element with a canvas that has no text, and a description for screen readers', () => {
    const body = page(`<div data-code-image="${encode('x = 1\ny = 2')}&alt=Two%20lines">fallback</div>`);
    const canvas = body.querySelector('canvas') as HTMLCanvasElement;
    expect(canvas.getAttribute('role')).toBe('img');
    expect(canvas.getAttribute('aria-label')).toBe('Two lines');
    expect(canvas.style.height).toBe(imageHeight(2) + 'px');
    expect(body.textContent).toBe('');
  });
  it('says only that it is code when there is no description', () => {
    expect(page(`<div data-code-image="${encode('x')}"></div>`).querySelector('canvas')?.getAttribute('aria-label')).toBe('Code, shown as an image');
  });
  it('says so when an image cannot be read, and leaves the others', () => {
    const body = page(`<div id="a" data-code-image="!!!">fallback</div><div id="b" data-code-image="${encode('x')}"></div>`);
    expect(body.querySelector('#a')?.textContent).toBe('This code image cannot be read.');
    expect(body.querySelector('#b canvas')).not.toBeNull();
  });
  it('draws each only once, however often the page asks', () => {
    const body = page(`<div data-code-image="${encode('x')}"></div>`);
    const canvas = body.querySelector('canvas');
    render();
    expect(body.querySelector('canvas')).toBe(canvas);
  });
});
