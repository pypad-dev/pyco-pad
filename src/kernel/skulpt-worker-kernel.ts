import type { Kernel, KernelEnd, RunIO, RunLimits } from './types';

// The page's side of Skulpt in a worker (skulpt-worker.ts). One worker is one Python; a run that will not stop is ended for sure by ending the worker, and the next run starts a new one.
export class SkulptWorkerKernel implements Kernel {
  readonly canStop = true;
  /** How long a stopped run is given to end by itself before the worker is ended (a test makes it short). */
  graceMs = 1500;

  private worker: Worker | null = null;
  private starting: Promise<void> | null = null;
  private runId = 0;
  private current: { id: number; io: RunIO; settle: (end: KernelEnd) => void } | null = null;

  start(): Promise<void> {
    if (this.starting) return this.starting;
    this.starting = new Promise<void>((resolve, reject) => {
      let worker: Worker;
      try {
        worker = new Worker(new URL('./skulpt-worker.ts', import.meta.url), { type: 'module' });
      } catch (e) {
        reject(new Error('Python could not start here (' + String(e) + ').'));
        return;
      }
      this.worker = worker;
      worker.onmessage = (event) => this.onMessage(event.data, resolve, reject);
      worker.onerror = (event) => {
        const reason = new Error('Python could not start (' + (event.message || 'its file did not load') + ').');
        reject(reason);
        this.fail(reason.message);
      };
      worker.postMessage({
        type: 'init',
        skulptUrl: new URL('vendor/skulpt.min.js', document.baseURI).href,
        stdlibUrl: new URL('vendor/skulpt-stdlib.js', document.baseURI).href,
      });
    });
    this.starting.catch(() => { this.starting = null; });
    return this.starting;
  }

  private onMessage(m: any, ready?: () => void, failed?: (e: Error) => void) {
    if (m.type === 'ready') ready?.();
    else if (m.type === 'failed') { failed?.(new Error('Python could not start (' + m.message + ').')); this.fail(); }
    else if (m.type === 'out') { try { this.current?.io.write(m.text); } catch { /* the run is being ended by whoever threw */ } }
    else if (m.type === 'input') {
      const run = this.current;
      if (!run) return;
      run.io.input(m.prompt).then(
        (text) => { if (this.current === run) this.worker?.postMessage({ type: 'answer', text }); },
        () => { if (this.current === run) this.worker?.postMessage({ type: 'cancel' }); },
      );
    } else if (m.type === 'done') {
      const run = this.current;
      if (!run || run.id !== m.id) return;
      this.current = null;
      run.settle({ error: m.error, stopped: m.stopped, timedOut: !m.stopped && typeof m.error === 'string' && m.error.includes('TimeLimitError') });
    }
  }

  async run(code: string, io: RunIO, limits: RunLimits): Promise<KernelEnd> {
    await this.start();
    return new Promise<KernelEnd>((settle) => {
      const id = ++this.runId;
      this.current = { id, io, settle };
      this.worker!.postMessage({ type: 'run', id, code, runMs: limits.runMs });
    });
  }

  stop(): void {
    const run = this.current;
    if (!run || !this.worker) return;
    this.worker.postMessage({ type: 'interrupt' });
    // A run that gives the worker no turn (it is in the middle of something long) is ended with the worker.
    setTimeout(() => {
      if (this.current !== run) return;
      this.fail();
      run.settle({ error: null, stopped: true, timedOut: false });
    }, this.graceMs);
  }

  /** Ends the worker; the next run starts a new one. A run that was going on ends with `reason` as its error. */
  private fail(reason?: string) {
    const run = this.current;
    this.current = null;
    this.worker?.terminate();
    this.worker = null;
    this.starting = null;
    if (run && reason) run.settle({ error: reason, stopped: false, timedOut: false });
  }
}
