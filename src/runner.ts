import type { Kernel } from './kernel/types';
import { OutputView } from './output-view';
import type { OutputPayload } from './protocol';

/** What a run came to, in the shape of PyNote's `exec`: what the program printed, and the error's text, or null if it ran without one (the PYCOPAD_OUTPUT payload). */
export type RunResult = OutputPayload;

// Runs the code in the engine (a Kernel) and shows what happens in the output panel (OutputView): the output as it comes, a line that marks how the run ended, a line to type into when
// the code asks for input, and the Safe Mode limits. It is the one place that knows both; the engine does not know the page, and the panel does not know Python.
export class Runner {
  /** Called once each time a run ends (the pad uses it to tell the page, when the page asked). */
  public onRunEnd: ((result: RunResult) => void) | null = null;
  /** Called when a run starts (true) and when it ends (false): the pad shows Stop while one runs, where the engine can be stopped. */
  public onRunningChange: ((running: boolean) => void) | null = null;

  private chkSafeMode: HTMLInputElement | null;
  private lineCount = 0;
  private charCount = 0;
  private terminated = false; // the run was ended here (Safe Mode's output limit): what the engine then says is not shown
  private stopRequested = false;
  private runId = 0;
  private running = false;

  // The output is cleared at once and left empty for this long before the program runs, so a rerun with identical output is seen to refresh.
  private static readonly START_DELAY_MS = 150;

  constructor(private kernel: Kernel, private view: OutputView = new OutputView()) {
    this.chkSafeMode = document.getElementById('chk-safe-mode') as HTMLInputElement | null;
    document.getElementById('btn-clear')?.addEventListener('click', () => this.clearOutput());
  }

  get isRunning(): boolean { return this.running; }
  /** True when a run can be stopped (the engine runs away from the page). */
  get canStop(): boolean { return this.kernel.canStop; }

  public clearOutput() { this.view.clear(); }
  /** The program's own text as the student saw it: no marker line, no notice. Empty if nothing has run. */
  public savedOutput(): string { return this.view.savedOutput(); }
  /** Puts earlier output back, as when the student returns to the question. */
  public showSaved(text: string) { this.view.showSaved(text); }

  private finish(error: string | null) {
    this.onRunEnd?.({ text: this.view.printedText(), error: error && error.trim() });
  }

  private setRunning(running: boolean) {
    this.running = running;
    this.onRunningChange?.(running);
  }

  private show(kind: 'success' | 'error' | 'stopped', text: string) {
    this.view.marker(kind, text);
  }

  private write = (text: string) => {
    if (this.terminated) return;
    this.view.write(text);
    this.lineCount += (text.match(/\n/g) || []).length;
    this.charCount += text.length;
    if (this.chkSafeMode?.checked && (this.lineCount > 100 || this.charCount > 50000)) {
      this.terminated = true;
      const message = this.lineCount > 100
        ? '[Safe Mode Error]: Code terminated. Generated output exceeded 100 lines.'
        : '[Safe Mode Error]: Code terminated. Output exceeded memory limits (50,000 characters).';
      this.show('error', '>>> Error\n' + message);
      this.finish(message);
      this.setRunning(false);
      this.kernel.stop();
      throw new Error('Output limit exceeded'); // (ends a run that is on the page; one in a worker is ended by stop)
    }
  };

  /** Ends the run that is going on, where the engine can be stopped. */
  public stop() {
    if (!this.running || !this.kernel.canStop) return;
    this.stopRequested = true;
    this.view.cancel();
    this.kernel.stop();
  }

  /** Ends any run (where the engine can be stopped) and clears the output, without a "stopped" line: Reset all. */
  public reset() {
    this.runId++; // (the run that is going on, if any, no longer shows anything)
    if (this.running && this.kernel.canStop) this.kernel.stop();
    this.view.cancel();
    this.view.clear();
    this.terminated = false;
    this.stopRequested = false;
    if (this.running) this.setRunning(false);
  }

  public runCode(code: string) {
    // Where a run can be stopped, Run is Stop while one goes on, so a second Run is not asked. Where it cannot (on the page), a new Run takes over from the one before.
    if (this.running && this.kernel.canStop) return;
    const id = ++this.runId;
    this.view.clear();
    this.lineCount = 0;
    this.charCount = 0;
    this.terminated = false;
    this.stopRequested = false;
    this.setRunning(true);
    void this.go(id, code);
  }

  private async go(id: number, code: string) {
    try {
      await this.kernel.start();
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      this.show('error', '>>> Error\n' + message);
      this.finish(message);
      this.setRunning(false);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, Runner.START_DELAY_MS));
    if (id !== this.runId) return;
    if (this.stopRequested) { this.endStopped(); this.setRunning(false); return; } // (stopped in the pause before it began: it is never given to the engine)

    const startedAt = performance.now();
    const safe = !!this.chkSafeMode?.checked;
    const end = await this.kernel.run(code, { write: this.write, input: (prompt) => this.view.readLine(prompt) }, { runMs: safe ? 1000 : Number.POSITIVE_INFINITY });
    if (id !== this.runId || this.terminated) return; // (the output limit ended it, and said so; or another run has started since)

    this.view.flush();
    if (end.stopped || this.stopRequested) { // (a stop while the code waited for input ends it with an interrupt of its own: still a stop)
      this.endStopped();
    } else if (end.error === null) {
      const ms = performance.now() - startedAt;
      this.show('success', `>>> Finished in ${ms < 1000 ? Math.max(1, Math.round(ms)) + ' ms' : (ms / 1000).toFixed(2) + ' s'}`);
      this.finish(null);
    } else {
      // The mirror of "Finished": a marker line, then the error itself (the marker is not part of the error that is reported)
      const message = end.timedOut ? '[Safe Mode Error]: Time limit exceeded. Execution timed out after 1.0 second.' : end.error;
      this.show('error', '>>> Error\n' + message);
      this.finish(message);
    }
    this.setRunning(false);
  }

  private endStopped() {
    this.show('stopped', '>>> Stopped');
    this.finish('Stopped.');
  }
}
