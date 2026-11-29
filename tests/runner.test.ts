// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const FIXTURE = `
  <button id="btn-clear"></button><input type="checkbox" id="chk-safe-mode" />
  <div id="output"></div>`;

const $ = (id: string) => document.getElementById(id) as HTMLElement;
// jsdom has no innerText layout, so the runner's innerText assignments are plain properties.
const outputText = () => Array.from($('output').children).map((c) => (c as any).innerText ?? c.textContent).join('');
let failWith: string | null;

async function makeRunner() {
  const { Runner } = await import('../src/runner');
  const { SkulptPageKernel } = await import('../src/kernel/skulpt-page');
  return new Runner(new SkulptPageKernel());
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  document.body.innerHTML = FIXTURE;
  failWith = null;
  (globalThis as any).Sk = {
    configure: ({ output }: any) => { (globalThis as any).__out = output; },
    python3: {},
    importMainWithBody: () => { if (failWith) throw failWith; (globalThis as any).__out('hello\n'); return {}; },
    misceval: { asyncToPromise: (fn: () => unknown) => Promise.resolve().then(fn) },
  };
});
afterEach(() => {
  vi.useRealTimers();
  delete (globalThis as any).Sk;
});

describe('Runner with the Skulpt page kernel: output', () => {
  it('clears the output at once and leaves it empty briefly before the result appears', async () => {
    const runner = await makeRunner();
    $('output').innerHTML = '<span>old output</span>';
    runner.runCode('print("hello")');
    expect(outputText()).toBe('');
    await vi.advanceTimersByTimeAsync(100);
    expect(outputText()).toBe(''); // still empty part-way through the pause
    await vi.advanceTimersByTimeAsync(100);
    expect(outputText()).toContain('hello');
  });

  it('shows the same pause again when the identical program is rerun', async () => {
    const runner = await makeRunner();
    runner.runCode('print("hello")');
    await vi.advanceTimersByTimeAsync(300);
    expect(outputText()).toContain('hello');
    runner.runCode('print("hello")');
    expect(outputText()).toBe('');
    await vi.advanceTimersByTimeAsync(300);
    expect(outputText()).toContain('hello');
  });

  it('reports how long the run took', async () => {
    const runner = await makeRunner();
    runner.runCode('print("hello")');
    await vi.advanceTimersByTimeAsync(300);
    expect(outputText()).toMatch(/>>> Finished in \d+ ms$/);
  });

  it('marks an error with a line before it, the mirror of the Finished line, and the error follows', async () => {
    failWith = 'NameError: x';
    const runner = await makeRunner();
    runner.runCode('boom');
    await vi.advanceTimersByTimeAsync(300);
    expect(outputText()).toMatch(/>>> Error\nNameError: x$/);
    expect(outputText()).not.toContain('Finished');
  });

  it('shows an error from the program', async () => {
    failWith = 'NameError: x';
    const runner = await makeRunner();
    runner.runCode('x');
    await vi.advanceTimersByTimeAsync(300);
    expect(outputText()).toContain('NameError: x');
  });

  it('says so when the engine has not loaded', async () => {
    delete (globalThis as any).Sk;
    const runner = await makeRunner();
    runner.runCode('print(1)');
    await vi.advanceTimersByTimeAsync(10);
    expect(outputText()).toContain('still loading');
  });
});

describe('Runner with the Skulpt page kernel: telling the page how a run ended', () => {
  // (jsdom has no innerText: make it the text, as a browser does for plain text)
  beforeEach(() => Object.defineProperty(HTMLElement.prototype, 'innerText', { configurable: true, get() { return this.textContent; }, set(v: string) { this.textContent = v; } }));
  afterEach(() => { delete (HTMLElement.prototype as any).innerText; });
  const ends = async (runner: any, code = 'print("hello")') => {
    const results: any[] = [];
    runner.onRunEnd = (r: unknown) => results.push(r);
    runner.runCode(code);
    await vi.advanceTimersByTimeAsync(300);
    return results;
  };
  it('gives the output as the student saw it, without the timing line, once per run', async () => {
    const runner = await makeRunner();
    expect(await ends(runner)).toEqual([{ text: 'hello', error: null }]);
  });
  it('gives an error as its own text, apart from what was printed (as PyNote\'s exec does)', async () => {
    failWith = 'NameError: x';
    const runner = await makeRunner();
    const [result] = await ends(runner);
    expect(result.error).toBe('NameError: x');
    expect(result.text).toBe('');
  });
  it('keeps what was printed before the error', async () => {
    const runner = await makeRunner();
    (globalThis as any).Sk.importMainWithBody = () => { (globalThis as any).__out('before\n'); throw 'ValueError: late'; };
    const [result] = await ends(runner);
    expect(result).toEqual({ text: 'before', error: 'ValueError: late' });
  });
  it('says so as an error when the engine has not loaded', async () => {
    delete (globalThis as any).Sk;
    const runner = await makeRunner();
    const [result] = await ends(runner);
    expect(result.error).toContain('still loading');
  });
  it('says nothing when nobody asked', async () => {
    const runner = await makeRunner();
    runner.runCode('print("hello")');
    await vi.advanceTimersByTimeAsync(300);
    expect(outputText()).toContain('hello'); // (no callback to call, and no error)
  });
});

