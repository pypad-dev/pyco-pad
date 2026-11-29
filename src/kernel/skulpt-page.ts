import type { Kernel, KernelEnd, RunIO, RunLimits } from './types';

// Skulpt on the page: the script is loaded by index.html, and the code runs in the page's own thread. It shares the page with the person's typing, so a program that never ends
// holds everything up and cannot be stopped (`canStop` is false): the worker kernel (skulpt-worker-kernel.ts) is for that.
export class SkulptPageKernel implements Kernel {
  readonly canStop = false;

  start(): Promise<void> {
    // @ts-ignore (Sk is a global from vendor/skulpt.min.js)
    return typeof Sk === 'undefined' ? Promise.reject(new Error('Python engine is still loading. Please try again in a moment.')) : Promise.resolve();
  }

  private builtinRead = (x: string) => {
    // @ts-ignore
    if (Sk.builtinFiles === undefined || Sk.builtinFiles['files'][x] === undefined) throw 'Err';
    // @ts-ignore
    return Sk.builtinFiles['files'][x];
  };

  run(code: string, io: RunIO, limits: RunLimits): Promise<KernelEnd> {
    // @ts-ignore
    Sk.configure({
      output: io.write,
      read: this.builtinRead,
      // @ts-ignore
      __future__: Sk.python3,
      execLimit: limits.runMs,
    });
    // @ts-ignore
    return Sk.misceval.asyncToPromise(() => Sk.importMainWithBody('<stdin>', false, code, true)).then(
      (): KernelEnd => ({ error: null, stopped: false, timedOut: false }),
      (err: any): KernelEnd => ({ error: String(err), stopped: false, timedOut: String(err).includes('TimeLimitError') }),
    );
  }

  stop(): void {}
}
