import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

// The builder is a single HTML file; its pure functions sit between BEGIN-PURE / END-PURE markers.
const html = readFileSync(new URL('../public/moodle-xml-builder.html', import.meta.url), 'utf8');
const block = html.slice(html.indexOf('// BEGIN-PURE'), html.indexOf('// END-PURE'));
const lib = new Function(
  `${block}; return { xmlEscape, cdata, mdToHtml, pycopadSnippet, startPageSnippet, validate, tagList, buildXml, versionHasCodeImages, cleanMarks, totalMarks, formatMarks, fileBase, padBase, splitPadSrc, versionChoices };`
)() as any;

const settings = { category: 'Week 1', tags: 'python', origin: 'https://pad.example/', strategy: 'default', format: 'monospaced' };
const q = (o: object = {}) => ({
  id: 'Q1', marks: 2, content: 'Print *hello*', model: '', feedback: '', starter: '', tags: '',
  wmin: '', wmax: '', attach: 0, required: true, mode: 'pycopad', lines: 10, ...o,
});

describe('escaping', () => {
  it('escapes XML special characters', () => {
    expect(lib.xmlEscape('a<b>&"c')).toBe('a&lt;b&gt;&amp;&quot;c');
  });
  it('splits ]]> inside CDATA', () => {
    expect(lib.cdata('a]]>b')).toBe('<![CDATA[a]]]]><![CDATA[>b]]>');
  });
});

describe('mdToHtml', () => {
  it('renders fenced code as a pre block with an inline font style', () => {
    const out = lib.mdToHtml('```\nx = 1 < 2\n```');
    expect(out).toContain('<pre style="');
    expect(out).toContain('x = 1 &lt; 2');
    expect(out).not.toContain('<style');
  });
  it('renders inline code with a font style, not a style element', () => {
    const out = lib.mdToHtml('use `len(x)` here');
    expect(out).toMatch(/<code style="font-family:[^"]*monospace[^"]*">len\(x\)<\/code>/);
  });
  it('passes Moodle MathJax delimiters through untouched', () => {
    const out = lib.mdToHtml('Solve \\(x^2 < 3\\) and *this*');
    expect(out).toContain('\\(x^2 &lt; 3\\)');
    expect(out).toContain('<em>this</em>');
  });
  it('does not apply Markdown inside math', () => {
    expect(lib.mdToHtml('$$a * b * c$$')).not.toContain('<em>');
  });
});

describe('validate', () => {
  it('accepts a good question', () => {
    expect(lib.validate([q()])).toEqual([]);
  });
  it('flags duplicate, missing id and empty content', () => {
    const p = lib.validate([q(), q(), q({ id: ' ', content: '' })]);
    expect(p.join('\n')).toMatch(/used twice/);
    expect(p.join('\n')).toMatch(/ID is required/);
    expect(p.join('\n')).toMatch(/content is empty/);
  });
  it('flags min words above max words', () => {
    expect(lib.validate([q({ wmin: 10, wmax: 5 })]).join()).toMatch(/minimum words/);
  });
});

describe('tagList', () => {
  it('merges file and question tags without case-insensitive repeats', () => {
    expect(lib.tagList(q({ tags: 'Python, loops\nloops' }), settings)).toEqual(['python', 'loops']);
  });
});

describe('buildXml', () => {
  const xml = lib.buildXml([q({ starter: 'x = 1\n', model: 'print(1)', tags: 'loops', wmin: 5, attach: 2 })], settings);

  it('is well-formed with a category and an essay question', () => {
    expect(xml).toContain('<text>$course$/Week 1</text>');
    expect(xml).toContain('<question type="essay">');
    expect(xml.trim().endsWith('</quiz>')).toBe(true);
  });
  it('writes id, marks, answer size and format', () => {
    expect(xml).toContain('<idnumber>Q1</idnumber>');
    expect(xml).toContain('<defaultgrade>2.0000000</defaultgrade>');
    expect(xml).toContain('<responsefieldlines>10</responsefieldlines>');
    expect(xml).toContain('<responseformat>monospaced</responseformat>');
  });
  it('adds the pad script only in codepad mode, with the trailing slash trimmed', () => {
    expect(xml).toContain('src="https://pad.example/pycopad-mdl-quiz.js" data-create-pad');
    expect(lib.buildXml([q({ mode: 'text' })], settings)).not.toContain('data-create-pad');
  });
  it('writes starter code, tags, word limits and attachments', () => {
    expect(xml).toContain('<responsetemplate format="plain_text"><text><![CDATA[x = 1\n]]>');
    expect(xml).toContain('<tag><text>python</text></tag><tag><text>loops</text></tag>');
    expect(xml).toContain('<minwordlimit>5</minwordlimit>');
    expect(xml).toContain('<maxwordlimit></maxwordlimit>');
    expect(xml).toContain('<attachments>2</attachments>');
  });
  it('omits the category block when none is set', () => {
    expect(lib.buildXml([q()], { ...settings, category: ' ' })).not.toContain('type="category"');
  });
  it('parses as XML with CDATA content intact', () => {
    const xml = lib.buildXml([q({ content: 'a ]]> b <c>' })], settings);
    const doc = new (new JSDOM('').window.DOMParser)().parseFromString(xml, 'text/xml');
    expect(doc.querySelector('parsererror')).toBeNull();
    expect(doc.querySelectorAll('question[type="essay"]')).toHaveLength(1);
    expect(doc.querySelector('questiontext > text')!.textContent).toContain('a ]]&gt; b &lt;c&gt;');
  });
});

describe('pad options', () => {
  it('leaves the script tag plain when no option is on', () => {
    const xml = lib.buildXml([q()], settings);
    expect(xml).not.toContain('data-notes');
    expect(xml).not.toContain('data-save-output');
  });

  it('writes the notes and saved-output options onto the script tag', () => {
    expect(lib.buildXml([q({ notes: true })], settings)).toContain('data-notes="true"');
    const xml = lib.buildXml([q({ saveOutput: true })], settings);
    expect(xml).toContain('data-save-output="true"');
    expect(xml).not.toContain('data-notes');
  });

  it('gives the shared sample snippet no options', () => {
    expect(lib.pycopadSnippet(settings)).not.toContain('data-notes');
  });
});

describe('versions', () => {
  it('loads the quiz script from the chosen release folder', () => {
    expect(lib.pycopadSnippet({ ...settings, version: 'v1.0' })).toContain('src="https://pad.example/v1.0/pycopad-mdl-quiz.js"');
    expect(lib.pycopadSnippet({ ...settings, version: '/v1.0.0/' })).toContain('src="https://pad.example/v1.0.0/pycopad-mdl-quiz.js"');
    expect(lib.buildXml([q()], { ...settings, version: 'latest' })).toContain('src="https://pad.example/latest/pycopad-mdl-quiz.js"');
  });
  it('no version is the original site at the root (questions from before versions)', () => {
    expect(lib.padBase({ origin: 'https://pad.example/', version: '' })).toBe('https://pad.example');
    expect(lib.padBase({ origin: 'https://pad.example/' })).toBe('https://pad.example');
  });
  it('reads the site and the release folder back from a script address', () => {
    expect(lib.splitPadSrc('https://pad.example/v1.0/pycopad-mdl-quiz.js')).toEqual({ origin: 'https://pad.example', version: 'v1.0' });
    expect(lib.splitPadSrc('https://pad.example/v1.2.3-rc.4/pycopad-mdl-quiz.js')).toEqual({ origin: 'https://pad.example', version: 'v1.2.3-rc.4' });
    expect(lib.splitPadSrc('https://pad.example/latest/pycopad-mdl-quiz.js')).toEqual({ origin: 'https://pad.example', version: 'latest' });
    expect(lib.splitPadSrc('https://pad.example/pycopad-mdl-quiz.js')).toEqual({ origin: 'https://pad.example', version: '' });
    expect(lib.splitPadSrc('https://host.example/pads/v1/pycopad-mdl-quiz.js')).toEqual({ origin: 'https://host.example/pads', version: 'v1' });
    expect(lib.splitPadSrc('not a url')).toEqual({ origin: '', version: '' });
  });
  it('offers each minor (newest first, recommended), latest, then every exact version', () => {
    const v = lib.versionChoices({ releases: ['v1.1.0-rc.1', 'v1.0.2', 'v1.0.1', 'v0.9.0'] });
    expect(v.recommended).toBe('v1.0');
    expect(v.choices).toEqual(['v1.0', 'v0.9', 'latest', 'v1.1.0-rc.1', 'v1.0.2', 'v1.0.1', 'v0.9.0']);
  });
  it('with no list of releases (none yet, or the site cannot be reached), the site root', () => {
    expect(lib.versionChoices(null)).toEqual({ recommended: '', choices: [] });
  });
});

describe('code images in the question text', () => {
  const frame = '<iframe src="https://pad.example/v1.1/code-image#Zm9yIHg&alt=A%20loop" title="Code (image)" width="100%" height="152" style="border:0"></iframe>';

  it('lets a code image through as an iframe, not as text', () => {
    const html = lib.mdToHtml('What does this print?\n\n' + frame + '\n\nThen explain.');
    expect(html).toContain('<iframe src="https://pad.example/v1.1/code-image#Zm9yIHg&amp;alt=A%20loop" title="Code (image)" width="100%" height="152" style="border:0"></iframe>');
    expect(html).not.toContain('&lt;iframe');
    expect(html).toContain('<p>What does this print?</p>');
    expect(html).toContain('<p>Then explain.</p>');
  });

  it('rebuilds the tag, so extra attributes are dropped', () => {
    const html = lib.mdToHtml('<iframe src="https://pad.example/code-image#abc" onload="alert(1)" height="90" srcdoc="x"></iframe>');
    expect(html).toBe('<iframe src="https://pad.example/code-image#abc" title="Code (image)" width="100%" height="90" style="border:0"></iframe>');
  });

  it('still escapes any other iframe or HTML', () => {
    for (const raw of [
      '<iframe src="https://evil.example/page"></iframe>',
      '<iframe src="https://pad.example/code-image?x=1"></iframe>',
      '<iframe src="javascript:alert(1)"></iframe>',
      '<script>alert(1)</script>',
      'text <iframe src="https://pad.example/code-image#abc"></iframe> inside a sentence',
    ]) {
      const html = lib.mdToHtml(raw);
      expect(html).not.toMatch(/<iframe|<script/);
    }
  });

  it('is written into the exported question text', () => {
    expect(lib.buildXml([q({ content: frame })], settings)).toContain('<iframe src="https://pad.example/v1.1/code-image#Zm9yIHg&amp;alt=A%20loop"');
  });
});

describe('Use buttons option', () => {
  it('leaves the script plain by default: the quiz script loads the buttons itself', () => {
    const xml = lib.buildXml([q()], settings);
    expect(xml).not.toContain('data-use-buttons');
    expect(xml).not.toContain('moodle-pre-decorator');
  });

  it('switches them off on the script when the option is off', () => {
    const xml = lib.buildXml([q({ useButtons: false })], settings);
    expect(xml).toMatch(/<script src="[^"]*pycopad-mdl-quiz\.js" data-create-pad[^>]*data-use-buttons="false"/);
    expect(xml).not.toContain('moodle-pre-decorator');
  });

  it('never writes the buttons script into the question itself', () => {
    expect(lib.buildXml([q({ mode: 'text', useButtons: true })], settings)).not.toContain('moodle-pre-decorator');
  });
});

describe('code image addresses', () => {
  const tag = (src: string) => `<iframe src="${src}" title="Code (image)" width="100%" height="130" style="border:0"></iframe>`;
  const out = (src: string) => `<iframe src="${src}" title="Code (image)" width="100%" height="130" style="border:0"></iframe>`;

  it('turns a relative address into the version the question loads', () => {
    expect(lib.mdToHtml(tag('./code-image#abc'), 'https://pad.example/v1.1')).toBe(out('https://pad.example/v1.1/code-image#abc'));
  });
  it('leaves a relative address as text when there is no version to resolve it against', () => {
    expect(lib.mdToHtml(tag('./code-image#abc'))).not.toContain('<iframe');
  });
  it('uses https for a site address, because the site answers nothing else and a secure page blocks the rest', () => {
    expect(lib.mdToHtml(tag('http://pad.example/v1.1/code-image#abc'))).toBe(out('https://pad.example/v1.1/code-image#abc'));
    expect(lib.mdToHtml(tag('HTTP://pad.example/code-image#abc'))).toBe(out('https://pad.example/code-image#abc'));
  });
  it('keeps http for a local test site', () => {
    expect(lib.mdToHtml(tag('http://localhost:5174/code-image.html#abc'))).toBe(out('http://localhost:5174/code-image.html#abc'));
    expect(lib.mdToHtml(tag('http://127.0.0.1:5174/code-image#abc'))).toBe(out('http://127.0.0.1:5174/code-image#abc'));
  });
  it('exports a relative address resolved against the chosen version', () => {
    const xml = lib.buildXml([q({ content: tag('./code-image#abc') })], { ...settings, version: 'v1.1' });
    expect(xml).toContain('src="https://pad.example/v1.1/code-image#abc"');
  });
  it('does not let a different host that merely starts with localhost keep http', () => {
    expect(lib.mdToHtml(tag('http://localhost.evil.example/code-image#abc'))).toContain('https://localhost.evil.example/code-image#abc');
  });
});

describe('code look', () => {
  const inline = lib.mdToHtml('Use `len(x)` here.');
  const block = lib.mdToHtml('```\nx = 1\n```');

  it('sets colour, weight and background on inline code itself, so the theme cannot recolour it', () => {
    expect(inline).toMatch(/<code style="[^"]*color:#000;[^"]*font-weight:500;[^"]*">len\(x\)<\/code>/);
    expect(inline).toContain('background:#f2f2f2');
  });
  it('gives code blocks the same look', () => {
    expect(block).toMatch(/<pre style="[^"]*color:#000;[^"]*background:#f2f2f2;[^"]*font-weight:500;/);
  });
  it('writes it into the exported question', () => {
    const xml = lib.buildXml([q({ content: 'Use `len(x)`.\n\n```\nx = 1\n```' })], settings);
    expect(xml.match(/<(code|pre) style="[^"]*color:#000;/g)).toHaveLength(2);
  });
});

describe('Lock question text option', () => {
  it('is off by default and writes nothing', () => {
    expect(lib.buildXml([q()], settings)).not.toContain('data-lock-text');
  });
  it('writes the flag onto the script when on', () => {
    expect(lib.buildXml([q({ lockText: true })], settings)).toMatch(/pycopad-mdl-quiz\.js" data-create-pad[^>]*data-lock-text="true"/);
  });
});

describe('the code image element in the question text', () => {
  const div = '<div data-code-image="Zm9yIHg&amp;alt=A%20loop">Code, shown as an image by the PycoPad script</div>';

  it('lets the element through, not as text', () => {
    const html = lib.mdToHtml('What does this print?\n\n' + div + '\n\nThen explain.');
    expect(html).toContain(div);
    expect(html).not.toContain('&lt;div');
    expect(html).toContain('<p>Then explain.</p>');
  });
  it('accepts the payload with a plain & too, and writes it as valid HTML', () => {
    expect(lib.mdToHtml('<div data-code-image="Zm9yIHg&alt=A%20loop"></div>')).toBe(div);
  });
  it('rebuilds the element, so extra attributes, scripts and other text are dropped', () => {
    expect(lib.mdToHtml('<div data-code-image="abc" onclick="alert(1)" style="x">hello</div>')).toBe('<div data-code-image="abc">Code, shown as an image by the PycoPad script</div>');
  });
  it('still escapes any other div, and an element with something else in its payload', () => {
    for (const raw of ['<div>hi</div>', '<div data-code-image="abc&other=1"></div>', '<div data-code-image="a b"></div>', '<div data-code-image="abc"><b>x</b></div>', 'text <div data-code-image="abc"></div> inside a sentence'])
      expect(lib.mdToHtml(raw)).toContain('&lt;');
  });
  it('makes a question without a pad load the PycoPad script, which draws the image', () => {
    const xml = lib.buildXml([q({ mode: 'text', content: div })], settings);
    expect(xml).toContain('<script src="https://pad.example/pycopad-mdl-quiz.js"></script>');
    expect(xml).not.toContain('data-create-pad');
  });
  it('leaves a text question with no code image without a script', () => {
    expect(lib.buildXml([q({ mode: 'text', content: 'Just text' })], settings)).not.toContain('<script');
  });
  it('does not add a second script to a question that has a pad', () => {
    const xml = lib.buildXml([q({ content: div })], settings);
    expect(xml.match(/pycopad-mdl-quiz\.js/g)).toHaveLength(1);
  });
});

describe('the start page text', () => {
  it('is the text a student sees if the script cannot load, then the script, from the version chosen', () => {
    const text = lib.startPageSnippet({ ...settings, version: 'v1.2.0' });
    expect(text).toMatch(/^<p data-pycopad-fallback>This test uses a Python code pad\./);
    expect(text).toContain('tell an invigilator before you start.</p>');
    expect(text).toMatch(/<script src="https:\/\/pad\.example\/v1\.2\.0\/pycopad-mdl-quiz\.js" data-start-check><\/script>$/);
  });
});

describe('the total of the marks', () => {
  it('adds the marks of every question, counting one that is not a number as nothing', () => {
    expect(lib.totalMarks([q({ marks: 2 }), q({ marks: '3.5' }), q({ marks: '' }), q({ marks: 'x' }), q({ marks: -1 })])).toBe(5.5);
    expect(lib.totalMarks([])).toBe(0);
  });
  it('shows it without a trail of decimals', () => {
    expect(lib.formatMarks(0.1 + 0.2)).toBe('0.3');
    expect(lib.formatMarks(12)).toBe('12');
  });
});

describe('the name of the set', () => {
  it('makes a file name: characters a file cannot have are dropped, and an empty one stays empty', () => {
    expect(lib.fileBase('Week 3: quiz/1?')).toBe('Week 3 quiz1');
    expect(lib.fileBase('  a   b ')).toBe('a b');
    expect(lib.fileBase('')).toBe('');
    expect(lib.fileBase(undefined)).toBe('');
  });
  it('is written into the XML as a comment before the quiz, and left out when there is none', () => {
    const named = lib.buildXml([q()], { ...settings, name: 'Week 3 quiz' });
    expect(named).toContain('<!-- codepad-set: Week 3 quiz -->');
    expect(named.indexOf('<!--')).toBeLessThan(named.indexOf('<quiz>'));
    expect(lib.buildXml([q()], settings)).not.toContain('<!--');
    expect(lib.buildXml([q()], { ...settings, name: 'a -- b' })).toContain('<!-- codepad-set: a - b -->');
  });
});

describe('marks are numbers', () => {
  it('turns what was typed or saved into a number, and says NaN when it is not one', () => {
    expect(lib.cleanMarks('2.5')).toBe(2.5);
    expect(lib.cleanMarks(' 3 ')).toBe(3);
    expect(lib.cleanMarks(4)).toBe(4);
    for (const bad of ['', '  ', 'abc', null, undefined, true]) expect(lib.cleanMarks(bad)).toBeNaN();
  });
});

describe('the code image element and the version it needs', () => {
  const div = '<div data-code-image="Zm9yIHg">Code, shown as an image by the PycoPad script</div>';
  const withVersion = (version: string | null) => ({ ...settings, origin: 'https://pad.example', version });
  const list = { latest: 'v1.1.1' };

  it('knows which versions draw it: 1.2.0 and later, not earlier ones or the original', () => {
    for (const v of ['v1.2', 'v1.2.0', 'v1.2.0-rc.13', 'v1.3.1', 'v2.0']) expect(lib.versionHasCodeImages(v, list), v).toBe(true);
    for (const v of ['v1.1', 'v1.1.1', 'v1.0.0', '']) expect(lib.versionHasCodeImages(v, list), v).toBe(false);
  });
  it('reads latest from the site\'s list, and says it cannot tell without it, or for a version it does not know', () => {
    expect(lib.versionHasCodeImages('latest', { latest: 'v1.1.1' })).toBe(false);
    expect(lib.versionHasCodeImages('latest', { latest: 'v1.2.0' })).toBe(true);
    expect(lib.versionHasCodeImages('latest', null)).toBeNull();
    expect(lib.versionHasCodeImages(null, list)).toBeNull();
    expect(lib.versionHasCodeImages('next', list)).toBeNull();
  });
  it('reports a question with the element when the version is too old, and not otherwise', () => {
    const problems = lib.validate([q({ content: div })], withVersion('v1.1.1'), list);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^Question 1: the code image element needs PycoPad 1\.2\.0 or later, and this set loads v1\.1\.1\./);
    expect(lib.validate([q({ content: div })], withVersion('v1.2.0-rc.13'), list)).toEqual([]);
    expect(lib.validate([q({ content: div })], withVersion(null), list)).toEqual([]);
    expect(lib.validate([q({ content: 'No image here' })], withVersion('v1.1.1'), list)).toEqual([]);
    expect(lib.validate([q({ content: '<iframe src="https://pad.example/v1.1/code-image#abc"></iframe>' })], withVersion('v1.1.1'), list)).toEqual([]); // (the iframe form works in any version)
  });
  it('still validates with no settings, as before', () => {
    expect(lib.validate([q({ content: div })])).toEqual([]);
  });
});
