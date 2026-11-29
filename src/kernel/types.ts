// What the pad needs from a Python engine, so that the pad does not know which one it has (docs/KERNEL.md). Skulpt on the page and Skulpt in a worker implement it;
// another engine (Pyodide) would too. The shape follows PyNote's Kernel (packages/core/src/kernel/types.ts), cut down to what one pad needs.

/** What a run may do while it goes on: write text, and ask the person for a line (`input()`). */
export interface RunIO {
  write(text: string): void;
  /** Resolves with what the person typed; rejects if the run is stopped while it waits. */
  input(prompt: string): Promise<string>;
}

export interface RunLimits {
  /** How long the code may run, in milliseconds (Infinity for no limit). */
  runMs: number;
}

/** How a run ended. `error` is the error's text, or null if the code ran to the end. */
export interface KernelEnd {
  error: string | null;
  /** True when the run was ended by `stop()`. */
  stopped: boolean;
  /** True when the run was ended by the time limit. */
  timedOut: boolean;
}

export interface Kernel {
  /** True when a run can be stopped from outside (an engine in a worker). The Run button becomes Stop while one runs; for an engine on the page, a run that does not end holds the page up and nothing can stop it. */
  readonly canStop: boolean;
  /** Gets the engine ready (loads it). Safe to call again. Rejects with the reason, for the person to read, if it cannot. */
  start(): Promise<void>;
  /** Runs `code`. Never rejects for an error in the code: that is in the result. */
  run(code: string, io: RunIO, limits: RunLimits): Promise<KernelEnd>;
  /** Asks the run that is going on to end. Its `run` then resolves with `stopped: true`. */
  stop(): void;
}
