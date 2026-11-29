# The Python engine (the kernel)

The pad does not know which Python engine it has. `src/kernel/types.ts` is the whole of what it asks of one:

| | |
|---|---|
| `canStop` | True when a run can be ended from outside (the engine runs away from the page). |
| `start()` | Gets the engine ready; rejects with a reason a person can read. |
| `run(code, io, limits)` | Runs the code. `io.write(text)` for output, `io.input(prompt)` for `input()`; `limits.runMs` is the time allowed. Resolves with `{ error, stopped, timedOut }`; it does not reject for an error in the code. |
| `stop()` | Ends the run that is going on; its `run` then resolves with `stopped: true`. |

It follows PyNote's `Kernel` (`packages/core/src/kernel/types.ts`), cut down to what one pad needs. Files, packages, restart, the slow-run question and the flood question are PyNote's and are not here.

## The parts

- **`runner.ts` (`Runner`)** is the one place that knows both the engine and the output panel: it clears the panel, waits the short pause that shows a rerun refreshing, gives the run to the engine with the Safe Mode limits, passes the output on, turns `input()` into a line in the panel, and writes the line that marks the end (`>>> Finished in 6 ms`, `>>> Error` and the error, or `>>> Stopped`). It tells the page how a run ended (`onRunEnd`) and tells the pad when a run starts and ends (`onRunningChange`).
- **`output-view.ts` (`OutputView`)** is the panel: text gathered and put on screen a few times a second, the end lines, the input line, saved output. It knows nothing about Python.
- **`kernel/skulpt-page.ts`** is Skulpt on the page (the default): the script is loaded by `index.html`, and the code runs in the page's own thread. A program that never ends holds the page up, and nothing can stop it (`canStop` is false).
- **`kernel/skulpt-worker.ts`, `kernel/skulpt-worker-kernel.ts`** is Skulpt in a web worker, chosen with `kernel=worker` in the pad's address (or `data-kernel="worker"` on the question's script). The page is never held up, the code cannot reach the page, and a run can be stopped: the worker is asked to stop at its next turn (every 50 ms), and if it does not end within 1.5 seconds the worker is ended and the next run starts a new one. `input()` is asked of the page and answered in a field in the output. The worker is from PyNote's `skulpt-worker.ts`, cut down to one pad (no cells that share variables, no files, no widget requests).

While a run goes on in an engine that `canStop`, the Run button reads **Stop** (and is red); the Run shortcuts stop it too. On the page it stays Run.

## Tests

- `tests/runner-kernel.test.ts` runs the Runner against an engine of its own making: each way a run can end, a stop (also in the pause before the run begins, and while the code waits for input), input, Safe Mode limits, and the panel.
- `tests/runner.test.ts` is the Runner with the Skulpt page kernel and a fake `Sk`.
- `e2e/kernel.e2e.ts` runs the real worker in Chromium, Firefox and WebKit: a run, an error, `while True` stopped (with the page still alive meanwhile), a run after a stop, `input()`, a stop while waiting for input, Safe Mode's time limit, and the default kernel unchanged. It also passes against the built files (`docs/TESTING-BROWSERS.md`).

## Not done

- **The worker is not the default.** Try it in Moodle first (`data-kernel="worker"`): module workers need a recent browser, and a school that blocks workers (or Safe Exam Browser) would show "Python could not start". Then make it the default, with `kernel=page` as the way back.
- **`index.html` still loads Skulpt on the page** (about 960 kB) even when the worker is used. Load it only for the page kernel.
- **Pyodide** would be another `Kernel`: far larger (about 10 MB), asynchronous, needs a worker, and a stop that interrupts needs `SharedArrayBuffer` (cross-origin isolation: see the Safari note in the widget manager's SIZING.md). PyNote has one (`kernel/pyodide.ts`, `pyodide-worker.ts`).
- **PyNote's watchdog** (a stopwatch outside Python that pauses during `input()` and asks the person to keep going or stop) is not here; Safe Mode's fixed limit is.
