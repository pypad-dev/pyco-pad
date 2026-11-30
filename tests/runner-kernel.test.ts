// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Runner } from '../src/runner';
import { OutputView } from '../src/output-view';
import type { Kernel, KernelEnd, RunIO, RunLimits } from '../src/kernel/types';

// The Runner with an engine of our own making: what it does with a run that ends in each way, with input, and with a stop; and what it asks of the engine.
// (innerText is plain text in a browser; jsdom has none)
beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(HTMLElement.prototype, 'innerText', { configurable: true, get() { return this.textContent; }, set(v: string) { this.textContent = v; } });
  document.body.innerHTML = '<button id="btn-clear"></button><input type="checkbox" id="chk-safe-mode" /><div id="output"></div>';
});
afterEach(() => { vi.useRealTimers(); delete (HTMLElement.prototype as any).innerText; });

const text = () => document.getElementById('output')!.textContent;

/** An engine that runs what the test says: `script` gets the run's io and limits, and resolves with how the run ended. */
class FakeKernel implements Kernel {
  canStop = true;
  stops = 0;
  started = 0;
  startError: Error | null = null;
  script: (io: RunIO, limits: RunLimits, finish: (end: KernelEnd) => void) => void = (_io, _limits, finish) => finish(ok);
  private settle: ((end: KernelEnd) => void) | null = null;
  limits: RunLimits | null = null;
  start() { this.started++; return this.startError ? Promise.reject(this.startError) : Promise.resolve(); }
  run(_code: string, io: RunIO, limits: RunLimits) {
    this.limits = limits;
    return new Promise<KernelEnd>((resolve) => { this.settle = resolve; this.script(io, limits, resolve); });
  }
  stop() { this.stops++; this.settle?.({ error: null, stopped: true, timedOut: false }); }
}
const ok: KernelEnd = { error: null, stopped: false, timedOut: false };
const settle = () => vi.advanceTimersByTimeAsync(300);

describe('the Runner and an engine', () => {
  it('shows what the code wrote, then the line that marks the end', async () => {
    const kernel = new FakeKernel();
    kernel.script = (io, _l, finish) => { io.write('hello\n'); finish(ok); };
    const runner = new Runner(kernel);
    runner.runCode('x');
    await settle();
    expect(text()).toMatch(/^hello\n>>> Finished in \d+ ms$/);
  });
  it('says the engine could not start, as an error', async () => {
    const kernel = new FakeKernel();
    kernel.startError = new Error('Python could not start here.');
    const runner = new Runner(kernel);
    const ends: any[] = [];
    runner.onRunEnd = (r) => ends.push(r);
    runner.runCode('x');
    await settle();
    expect(text()).toContain('>>> Error\nPython could not start here.');
    expect(ends).toEqual([{ text: '', error: 'Python could not start here.' }]);
    expect(runner.isRunning).toBe(false);
  });
  it('gives the run to the engine with no time limit, and with 1 second in Safe Mode', async () => {
    const kernel = new FakeKernel();
    const runner = new Runner(kernel);
    runner.runCode('x');
    await settle();
    expect(kernel.limits!.runMs).toBe(Infinity);
    (document.getElementById('chk-safe-mode') as HTMLInputElement).checked = true;
    runner.runCode('x');
    await settle();
    expect(kernel.limits!.runMs).toBe(1000);
  });
  it('says a time-out in its own words', async () => {
    const kernel = new FakeKernel();
    kernel.script = (_io, _l, finish) => finish({ error: 'TimeLimitError: x', stopped: false, timedOut: true });
    const runner = new Runner(kernel);
    runner.runCode('x');
    await settle();
    expect(text()).toContain('>>> Error\n[Safe Mode Error]: Time limit exceeded.');
  });
  it('ends a run that prints too much in Safe Mode, asks the engine to stop, and says so once', async () => {
    const kernel = new FakeKernel();
    (document.getElementById('chk-safe-mode') as HTMLInputElement).checked = true;
    let threw = false;
    kernel.script = (io) => { try { for (let i = 0; i < 200; i++) io.write('line\n'); } catch { threw = true; } };
    const runner = new Runner(kernel);
    const ends: any[] = [];
    runner.onRunEnd = (r) => ends.push(r);
    runner.runCode('x');
    await settle();
    expect(threw).toBe(true);
    expect(kernel.stops).toBe(1);
    expect(text().match(/exceeded 100 lines/g)).toHaveLength(1);
    expect(ends).toHaveLength(1);
    expect(runner.isRunning).toBe(false);
  });
});

describe('Run and Stop', () => {
  it('lets a new Run take over where the engine cannot be stopped (on the page)', async () => {
    const kernel = new FakeKernel();
    kernel.canStop = false;
    let runs = 0;
    kernel.script = (io, _l, finish) => { runs++; io.write('run ' + runs + '\n'); finish(ok); };
    const runner = new Runner(kernel);
    runner.runCode('x');
    runner.runCode('x'); // (pressed again straight away)
    await settle();
    expect(runs).toBe(1); // the first never reached the engine: the second took over
    expect(text()).toContain('run 1');
    expect(text().match(/>>> Finished/g)).toHaveLength(1);
    expect(runner.isRunning).toBe(false);
  });
  it('says when a run starts and when it ends, and ignores a second Run while one goes on', async () => {
    const kernel = new FakeKernel();
    kernel.script = () => {}; // (never ends by itself)
    const runner = new Runner(kernel);
    const changes: boolean[] = [];
    runner.onRunningChange = (r) => changes.push(r);
    runner.runCode('x');
    expect(runner.isRunning).toBe(true);
    runner.runCode('y');
    await settle();
    expect(kernel.started).toBe(1);
    runner.stop();
    await settle();
    expect(changes).toEqual([true, false]);
  });
  it('stops a run that goes on: the engine is asked, and the output says Stopped, not an error', async () => {
    const kernel = new FakeKernel();
    kernel.script = (io) => io.write('partial\n');
    const runner = new Runner(kernel);
    const ends: any[] = [];
    runner.onRunEnd = (r) => ends.push(r);
    runner.runCode('x');
    await settle();
    runner.stop();
    await settle();
    expect(kernel.stops).toBe(1);
    expect(text()).toMatch(/partial\n>>> Stopped$/);
    expect(text()).not.toContain('Error');
    expect(ends).toEqual([{ text: 'partial', error: 'Stopped.' }]);
    expect(runner.isRunning).toBe(false);
  });
  it('stops a run that has not begun yet (in the pause before it) without ever giving it to the engine', async () => {
    const kernel = new FakeKernel();
    const run = vi.spyOn(kernel, 'run');
    const runner = new Runner(kernel);
    runner.runCode('x');
    runner.stop();
    await settle();
    expect(run).not.toHaveBeenCalled();
    expect(text()).toContain('>>> Stopped');
    expect(runner.isRunning).toBe(false);
  });
  it('can run again after a stop', async () => {
    const kernel = new FakeKernel();
    kernel.script = () => {};
    const runner = new Runner(kernel);
    runner.runCode('x');
    await settle();
    runner.stop();
    await settle();
    kernel.script = (io, _l, finish) => { io.write('second\n'); finish(ok); };
    runner.runCode('y');
    await settle();
    expect(text()).toContain('second');
    expect(text()).toContain('>>> Finished');
  });
  it('does nothing for Stop when the engine cannot be stopped (on the page)', async () => {
    const kernel = new FakeKernel();
    kernel.canStop = false;
    kernel.script = () => {};
    const runner = new Runner(kernel);
    runner.runCode('x');
    await settle();
    runner.stop();
    expect(kernel.stops).toBe(0);
    expect(runner.canStop).toBe(false);
  });
});

describe('input()', () => {
  it('puts the question in the output with a field, and gives the engine what was typed', async () => {
    const kernel = new FakeKernel();
    let answer = '';
    kernel.script = (io, _l, finish) => { void io.input('Name? ').then((a) => { answer = a; io.write('Hi ' + a + '\n'); finish(ok); }); };
    const runner = new Runner(kernel);
    runner.runCode('x');
    await settle();
    const field = document.querySelector('#output input') as HTMLInputElement;
    expect(field).not.toBeNull();
    expect(field.getAttribute('aria-label')).toBe('Name?');
    field.value = 'Sam';
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await settle();
    expect(answer).toBe('Sam');
    expect(document.querySelector('#output input')).toBeNull();
    expect(text()).toContain('Name? Sam');
    expect(text()).toContain('Hi Sam');
  });
  it('rejects the question when the run is stopped while it waits', async () => {
    const kernel = new FakeKernel();
    let rejected = false;
    kernel.script = (io) => { io.input('Wait: ').catch(() => { rejected = true; }); };
    const runner = new Runner(kernel);
    runner.runCode('x');
    await settle();
    runner.stop();
    await settle();
    expect(rejected).toBe(true);
    expect(document.querySelector('#output input')).toBeNull();
  });
});

describe('the output panel', () => {
  it('puts text on screen within a moment, and all of it at the end', () => {
    const view = new OutputView(document.getElementById('output')!);
    view.write('a');
    view.write('b\n');
    expect(text()).toBe('');
    vi.advanceTimersByTime(60);
    expect(text()).toBe('ab\n');
  });
  it('puts a marker on a line of its own in the text, when what was printed did not end with a newline', () => {
    const view = new OutputView(document.getElementById('output')!);
    view.write('no newline');
    view.marker('error', '>>> Error\nboom');
    expect(view.savedOutput()).toBe('no newline\n>>> Error\nboom');
  });
  it('leaves the end markers and notices out of the saved output, and keeps an error', () => {
    const view = new OutputView(document.getElementById('output')!);
    view.write('printed\n');
    view.marker('error', '>>> Error\nNameError: x');
    view.marker('stopped', '>>> Stopped');
    view.marker('success', '>>> Finished in 1 ms');
    expect(view.savedOutput()).toBe('printed\n>>> Error\nNameError: x');
    expect(view.printedText()).toBe('printed');
  });
});
