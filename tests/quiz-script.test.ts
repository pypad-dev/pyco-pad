// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const source = readFileSync('public/pycopad-mdl-quiz.js', 'utf8');

// Runs the script as the browser does for a <script src=".../v1.1.0/pycopad-mdl-quiz.js"> in a question: the folder of its own address is the version it loads from
function run(attributes = '', src = 'https://pad.example/v1.1.0/pycopad-mdl-quiz.js') {
  document.head.innerHTML = '';
  document.body.innerHTML = '<div class="que"><div class="formulation"><pre>x = 1</pre><div class="answer"><textarea name="q1:1_answer"></textarea></div></div></div>';
  const tag = document.createElement('script');
  tag.src = src;
  tag.setAttribute('data-create-pad', '');
  for (const [name, value] of Object.entries(Object.fromEntries(attributes.split(' ').filter(Boolean).map((a) => a.split('='))))) tag.setAttribute(name, value);
  document.querySelector('.formulation')!.appendChild(tag);
  Object.defineProperty(document, 'currentScript', { value: tag, configurable: true });
  new Function(source)();
}

const loaded = () => [...document.head.querySelectorAll('script')].map((s) => s.getAttribute('src'));

beforeEach(() => {
  delete (window as any).__pycopadButtonsLoading;
  delete (window as any).__pycopadImagesLoading;
  delete (window as any).PycoPadCodeImages;
  delete (window as any).__pythonIdeHeightListenerAttached;
  delete (window as any).LMS_WIDGET_MANAGER_URL;
  delete (window as any).LMSWidgetManager;
});

describe('the quiz script', () => {
  it('loads the Use buttons script from its own folder, so the same version', () => {
    run();
    expect(loaded()).toContain('https://pad.example/v1.1.0/moodle-pre-decorator.js');
    expect(loaded()).toContain('https://pad.example/v1.1.0/lms-widget-manager.iife.js');
  });

  it('makes a doubled slash in its own address one, so the rest is asked for at the address the site answers without a redirect', () => {
    run('', 'https://pad.example//v1.2.0/pycopad-mdl-quiz.js');
    expect(loaded()).toContain('https://pad.example/v1.2.0/moodle-pre-decorator.js');
    expect(loaded()).toContain('https://pad.example/v1.2.0/lms-widget-manager.iife.js');
    expect(loaded().some((s) => /\/\/v1/.test(s ?? ''))).toBe(false);
    expect(document.querySelector('iframe')?.getAttribute('src') ?? '').not.toContain('//v1');
  });

  it('loads it once, however many questions are on the page', () => {
    run();
    run();
    // (each run clears the head, so look at the flag the second run honoured)
    expect((window as any).__pycopadButtonsLoading).toBe(true);
  });
});

describe('code images on the page', () => {
  const image = '<div data-code-image="eCA9IDE">fallback</div>';
  const withImage = (attributes = '') => { run(attributes); document.querySelector('.formulation')!.insertAdjacentHTML('beforeend', image); };

  it('loads code-images.js from its own folder when the page has a code image', () => {
    document.head.innerHTML = '';
    document.body.innerHTML = image;
    const tag = document.createElement('script');
    tag.src = 'https://pad.example/v1.2.0/pycopad-mdl-quiz.js';
    document.body.appendChild(tag);
    Object.defineProperty(document, 'currentScript', { value: tag, configurable: true });
    new Function(source)();
    expect(loaded()).toContain('https://pad.example/v1.2.0/code-images.js');
  });
  it('works without a pad on the page: a question that is only text and a code image', () => {
    document.head.innerHTML = '';
    document.body.innerHTML = image;
    const tag = document.createElement('script');
    tag.src = 'https://pad.example/v1.2.0/pycopad-mdl-quiz.js';
    Object.defineProperty(document, 'currentScript', { value: tag, configurable: true });
    new Function(source)();
    expect(loaded()).toEqual(['https://pad.example/v1.2.0/code-images.js']);
  });
  it('loads nothing extra when the page has none', () => {
    run();
    expect(loaded()).not.toContain('https://pad.example/v1.1.0/code-images.js');
  });
  it('asks a loaded drawer to draw again rather than loading it twice', () => {
    let calls = 0;
    (window as any).PycoPadCodeImages = { render: () => calls++ };
    document.head.innerHTML = '';
    document.body.innerHTML = image;
    const tag = document.createElement('script');
    tag.src = 'https://pad.example/v1.2.0/pycopad-mdl-quiz.js';
    Object.defineProperty(document, 'currentScript', { value: tag, configurable: true });
    new Function(source)();
    expect(calls).toBe(1);
    expect(loaded()).toEqual([]);
  });
});

describe('the setup check', () => {
  const page = (attributes: string) => {
    (window as any).fetch = () => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });
    document.head.innerHTML = '';
    document.body.innerHTML = '<p>Setup</p>';
    const tag = document.createElement('script');
    tag.src = 'https://pad.example/v1.2.0/pycopad-mdl-quiz.js';
    for (const a of attributes.split(' ').filter(Boolean)) tag.setAttribute(a, '');
    document.body.appendChild(tag);
    Object.defineProperty(document, 'currentScript', { value: tag, configurable: true });
    new Function(source)();
  };
  it('shows a frame of the site\'s setup page where the script is, only when asked', () => {
    page('');
    expect(document.querySelector('iframe')).toBeNull();
    page('data-preload');
    expect(document.querySelector('iframe')?.getAttribute('src')).toBe('https://pad.example/v1.2.0/setup');
    expect(document.querySelectorAll('iframe')).toHaveLength(1);
  });
  it('fetches the page\'s scripts and shows the setup page at single-slash addresses even when its own address has a doubled slash', async () => {
    const asked: string[] = [];
    (window as any).fetch = (url: string) => { asked.push(url); return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)), json: () => Promise.resolve({}) }); };
    document.body.innerHTML = '<p>Setup</p>';
    const tag = document.createElement('script');
    tag.src = 'https://pad.example//v1.2.0/pycopad-mdl-quiz.js';
    tag.setAttribute('data-preload', '');
    document.body.appendChild(tag);
    Object.defineProperty(document, 'currentScript', { value: tag, configurable: true });
    new Function(source)();
    await new Promise((r) => setTimeout(r, 0));
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.filter((u) => /\/\/v1/.test(u))).toEqual([]);
    expect(document.querySelector('iframe')?.getAttribute('src')).toBe('https://pad.example/v1.2.0/setup');
  });
  it('says the page\'s own scripts are ready when they all load, and names the one that does not', async () => {
    page('data-preload');
    await new Promise((r) => setTimeout(r, 0));
    expect(document.querySelector('[role=status]')?.textContent).toContain('ready');
    (window as any).fetch = (url: string) => Promise.resolve({ ok: !url.endsWith('code-images.js'), arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });
    document.body.innerHTML = '<p>Setup</p>';
    const tag = document.createElement('script');
    tag.src = 'https://pad.example/v1.2.0/pycopad-mdl-quiz.js';
    tag.setAttribute('data-preload', '');
    document.body.appendChild(tag);
    Object.defineProperty(document, 'currentScript', { value: tag, configurable: true });
    new Function(source)();
    await new Promise((r) => setTimeout(r, 0));
    expect(document.querySelector('[role=status]')?.textContent).toContain('could not load: code-images.js');
  });
});

describe('the start check', () => {
  let failing: string[];
  beforeEach(() => {
    vi.useFakeTimers();
    failing = [];
    (window as any).fetch = (url: string) => Promise.resolve(url.endsWith('version.json')
      ? { ok: true, json: () => Promise.resolve({ version: '1.2.0' }) }
      : { ok: !failing.some((f) => url.endsWith(f)), arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });
  });
  afterEach(() => vi.useRealTimers());
  const fallback = '<p data-pycopad-fallback>If you see only this message, tell an invigilator.</p>';
  const start = (src = 'https://pad.example/v1.2/pycopad-mdl-quiz.js') => {
    document.head.innerHTML = '';
    document.body.innerHTML = fallback;
    const tag = document.createElement('script');
    tag.src = src;
    tag.setAttribute('data-start-check', '');
    document.body.appendChild(tag);
    Object.defineProperty(document, 'currentScript', { value: tag, configurable: true });
    new Function(source)();
    const frame = document.querySelector('iframe') as HTMLIFrameElement;
    return { frame, status: () => document.querySelector('[role=status]')!.textContent ?? '', detail: () => document.querySelector('[role=status] + p')!.textContent ?? '' };
  };
  // jsdom draws nothing, so stand in for code-images.js: the image is drawn as soon as it is asked for
  const drawImages = () => document.querySelectorAll('[data-code-image]').forEach((el) => el.replaceChildren(document.createElement('canvas')));
  const fromPad = (frame: HTMLIFrameElement, payload: unknown, source: unknown = frame.contentWindow) => {
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'PYCOPAD_OUTPUT', payload }, source: source as Window }));
  };
  const settleFor = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  it('hides the page\'s own text and shows the code image and a pad that runs hello world, from its own folder', () => {
    const { frame, status } = start();
    expect((document.querySelector('[data-pycopad-fallback]') as HTMLElement).hidden).toBe(true);
    expect(frame.getAttribute('src')).toBe('https://pad.example/v1.2/?autorun=true&shareOutput=true#b=cHJpbnQoImhlbGxvIHdvcmxkIik');
    expect(document.querySelector('[data-code-image="cHJpbnQoImhlbGxvIHdvcmxkIik"]')).not.toBeNull();
    expect(status()).toContain('Checking');
  });
  it('says it is ready only when the image is drawn, the pad printed exactly hello world and the page scripts loaded', async () => {
    const { frame, status } = start();
    drawImages();
    fromPad(frame, { error: null, text: 'hello world' });
    await settleFor(600);
    expect(status()).toContain('loaded and run');
  });
  it('is not fooled by other output, an error, or a message from another frame', async () => {
    const { frame, status } = start();
    drawImages();
    fromPad(frame, { error: null, text: 'hello' });
    fromPad(frame, { error: 'NameError: x', text: 'hello world' });
    fromPad(frame, { error: null, text: 'hello world' }, window);
    await settleFor(600);
    expect(status()).toContain('Checking');
  });
  it('is not ready while a page script is missing, and names it', async () => {
    failing = ['lms-widget-manager.iife.js'];
    const { frame, status } = start();
    drawImages();
    fromPad(frame, { error: null, text: 'hello world' });
    await settleFor(600);
    expect(status()).toContain('Checking');
    await settleFor(20001);
    expect(status()).toBe('Not working: the page scripts (lms-widget-manager.iife.js) did not load. Tell an invigilator before you start.');
  });
  it('names what did not load once the wait is over', async () => {
    const { status } = start();
    await settleFor(20001);
    expect(status()).toBe('Not working: the example code box and the code pad did not load. Tell an invigilator before you start.');
  });
  it('names only the pad when the rest is fine', async () => {
    const { status } = start();
    drawImages();
    await settleFor(20001);
    expect(status()).toContain('the code pad did not load');
    expect(status()).not.toContain('example code box');
    expect(status()).not.toContain('page scripts');
  });
  it('says which release the address came to, and where from, for finding a fault', async () => {
    const { detail } = start();
    await settleFor(10);
    expect(detail()).toBe('Version 1.2.0, loaded from https://pad.example/v1.2');
  });
  it('says so when the version cannot be read', async () => {
    (window as any).fetch = (url: string) => (url.endsWith('version.json') ? Promise.reject(new Error('blocked')) : Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) }));
    const { detail } = start();
    await settleFor(10);
    expect(detail()).toBe('Version not known, loaded from https://pad.example/v1.2');
  });
});

describe('the wording of the checks', () => {
  beforeEach(() => { vi.useFakeTimers(); (window as any).fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({}), arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) }); });
  afterEach(() => { vi.useRealTimers(); delete (window as any).PYTHON_IDE_STRINGS; });
  const start = (strings?: object) => {
    if (strings) (window as any).PYTHON_IDE_STRINGS = strings; else delete (window as any).PYTHON_IDE_STRINGS;
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    const tag = document.createElement('script');
    tag.src = 'https://pad.example/v1.2.0/pycopad-mdl-quiz.js';
    tag.setAttribute('data-start-check', '');
    document.body.appendChild(tag);
    Object.defineProperty(document, 'currentScript', { value: tag, configurable: true });
    new Function(source)();
  };
  it('can be changed by a page that sets just those strings first, the rest keeping their wording', async () => {
    start({ checkNotWorking: 'Rhywbeth o\u2019i le: {parts}', checkImagePart: 'y blwch', checkPadPart: 'y pad', checkJoin: ' a ' });
    await vi.advanceTimersByTimeAsync(20001);
    expect(document.querySelector('[role=status]')?.textContent).toBe('Rhywbeth o\u2019i le: y blwch a y pad');
    expect((window as any).PYTHON_IDE_STRINGS.useCodeBtn).toBe('Use');
  });
});

describe('telling a pad which question it is in', () => {
  const frameOnPage = (name: string | null) => {
    run('data-strategy=default');
    const container = document.createElement('div');
    container.className = 'lms-widget-container';
    if (name) container.setAttribute('data-lms-textarea-name', name);
    const frame = document.createElement('iframe');
    frame.setAttribute('data-lms-widget', 'true');
    container.appendChild(frame);
    document.body.appendChild(container);
    const post = vi.spyOn(frame.contentWindow as Window, 'postMessage');
    const ask = (source: unknown) => window.dispatchEvent(new MessageEvent('message', { data: { type: 'PYCOPAD_CONTEXT_REQUEST' }, source: source as Window }));
    return { frame, post, ask };
  };

  it('answers a pad with the name of its answer box, which holds the attempt and the question', () => {
    const { frame, post, ask } = frameOnPage('q123:1_answer');
    ask(frame.contentWindow);
    expect(post).toHaveBeenCalledWith({ type: 'PYCOPAD_CONTEXT', payload: { key: 'q123:1_answer' } }, '*');
  });
  it('says nothing to a window that is not one of its frames', () => {
    const { post, ask } = frameOnPage('q123:1_answer');
    ask(window);
    expect(post).not.toHaveBeenCalled();
  });
  it('says nothing when the frame has no answer box name', () => {
    const { frame, post, ask } = frameOnPage(null);
    ask(frame.contentWindow);
    expect(post).not.toHaveBeenCalled();
  });
});

describe('the frame takes the pad\'s theme background', () => {
  const tell = (background: unknown, fromFrame = true) => {
    run('data-strategy=default');
    const frame = document.createElement('iframe');
    frame.setAttribute('data-lms-widget', 'true');
    document.body.appendChild(frame);
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'PYCOPAD_THEME', payload: { background } }, source: (fromFrame ? frame.contentWindow : window) as Window }));
    return frame;
  };
  it('sets the frame background, so the corners behind the pad are not another theme\'s colour', () => {
    expect(tell('rgb(243, 243, 243)').style.background).toContain('rgb(243, 243, 243)');
  });
  it('ignores a window that is not its frame, and anything that is not a colour', () => {
    expect(tell('#fff', false).style.background).toBe('');
    expect(tell('url(http://x/y)').style.background).toBe('');
  });
});

describe('asking for the worker kernel', () => {
  const frameSrc = (attributes: string) => { run(attributes); return document.querySelector('iframe[data-lms-widget]')!.getAttribute('src')!; };
  it('adds kernel=worker to the pad\'s address when the script says data-kernel="worker"', () => {
    expect(frameSrc('data-strategy=default data-kernel=worker')).toContain('&kernel=worker');
  });
  it('says nothing about the kernel otherwise', () => {
    expect(frameSrc('data-strategy=default')).not.toContain('kernel=');
    expect(frameSrc('data-strategy=default data-kernel=page')).not.toContain('kernel=');
  });
});

describe('the frame\'s height', () => {
  // (the pad's own numbers, src/frame-sizing.ts, are the ones the page uses before the pad has reported)
  const sizing = () => (window as any).PYCOPAD_SIZING;
  const reportHeight = (frame: HTMLIFrameElement, height: unknown) =>
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'SYNC_HEIGHT', payload: { height } }, source: frame.contentWindow as Window }));
  const framed = () => {
    run('data-strategy=default');
    const container = document.createElement('div');
    container.className = 'lms-widget-container';
    const frame = document.createElement('iframe');
    frame.setAttribute('data-lms-widget', 'true');
    frame.setAttribute('height', '300');
    container.appendChild(frame);
    document.body.appendChild(container);
    return { frame, container };
  };

  it('starts from the same height the pad would ask for, for any number of rows', async () => {
    const { desiredHeight } = await import('../src/frame-sizing');
    run('data-strategy=default');
    for (let rows = 0; rows < 80; rows++) expect(sizing().initialHeight(rows), `${rows} rows`).toBe(desiredHeight(rows, 11));
  });
  it('has the same floor and fallback as the protocol, and the same formula for the rest', async () => {
    const { SIZING } = await import('../src/protocol');
    run('data-strategy=default');
    expect(sizing().least).toBe(SIZING.least);
    expect(sizing().fallback).toBe(SIZING.fallback);
    // (the formula's chrome, line ratio and font size are inside initialHeight: it gives what the protocol's numbers give)
    for (const rows of [10, 25, 50]) expect(sizing().initialHeight(rows)).toBe(Math.round(SIZING.chrome + rows * (SIZING.fontPt * 4 / 3) * SIZING.lineRatio));
  });
  it('accepts only a finite number that is not under the floor', () => {
    run('data-strategy=default');
    for (const bad of [0, 1, 179, -500, NaN, Infinity, -Infinity, '300', null, undefined, {}, []]) expect(sizing().accepts(bad), String(bad)).toBe(false);
    for (const good of [180, 181, 250.5, 4000]) expect(sizing().accepts(good), String(good)).toBe(true);
  });
  it('applies a report from its own frame, and only a good one', () => {
    const { frame, container } = framed();
    reportHeight(frame, 420);
    expect(frame.getAttribute('height')).toBe('420');
    expect(container.style.height).toBe('420px');
    for (const bad of [0, 100, NaN, Infinity, '500']) {
      reportHeight(frame, bad);
      expect(frame.getAttribute('height'), String(bad)).toBe('420');
    }
  });
  it('applies the same report twice with no further change (a write that repeats is harmless)', () => {
    const { frame, container } = framed();
    reportHeight(frame, 333);
    reportHeight(frame, 333);
    expect(frame.getAttribute('height')).toBe('333');
    expect(container.style.height).toBe('333px');
  });
  it('follows a frame that gets shorter as well as taller', () => {
    const { frame } = framed();
    reportHeight(frame, 600);
    reportHeight(frame, 260);
    expect(frame.getAttribute('height')).toBe('260');
  });
  it('ignores a report that does not come from one of its frames', () => {
    const { frame } = framed();
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'SYNC_HEIGHT', payload: { height: 900 } }, source: window }));
    expect(frame.getAttribute('height')).toBe('300');
  });
});

describe('the pad\'s address', () => {
  const frameSrc = (attributes: string) => { run(attributes); return document.querySelector('iframe[data-lms-widget]')!.getAttribute('src')!; };

  it('puts the options after #, so every question asks for the same address and the browser keeps one copy of the page', () => {
    const src = frameSrc('data-strategy=default data-notes=true data-editor=cm6');
    expect(src).toMatch(/\/#sync=true&notes=true&editor=cm6$/);
    expect(src).not.toContain('?');
  });
});

describe('asking for the CodeMirror 6 editor', () => {
  const frameSrc = (attributes: string) => { run(attributes); return document.querySelector('iframe[data-lms-widget]')!.getAttribute('src')!; };

  it('adds editor=cm6 to the pad\'s address when the script says data-editor="cm6"', () => {
    expect(frameSrc('data-strategy=default data-editor=cm6')).toContain('&editor=cm6');
  });
  it('says nothing about the editor otherwise, so the pad uses the textarea editor', () => {
    expect(frameSrc('data-strategy=default')).not.toContain('editor=');
    expect(frameSrc('data-strategy=default data-editor=textarea')).not.toContain('editor=');
  });
  it('keeps the other options beside it', () => {
    const src = frameSrc('data-strategy=default data-notes=true data-save-output=true data-editor=cm6');
    expect(src).toMatch(/#sync=true.*&notes=true&saveOutput=true&editor=cm6$/);
  });
});

