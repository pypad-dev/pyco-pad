// Skulpt in a web worker: the code runs here, away from the page, so the page is never held up by it, a run can really be stopped, and the code cannot reach the page (a worker has no
// `document`). The page sends code and a time limit; this sends back output, a question when the code calls input(), and how the run ended. (From PyNote's skulpt-worker.ts, cut down to one pad.)
// (`self` is the worker itself; this file is a module, and TypeScript's page types call it a Window, so it is used through `worker`)
const worker = self as any;
const post = (message: unknown) => worker.postMessage(message);

let Sk: any;
let answer: ((text: string) => void) | null = null;
let rejectAnswer: ((error: Error) => void) | null = null;
let stopped = false;

/** Skulpt looks for `window` in places; a worker has none, so `window` is the worker itself (and `document` stays missing). */
worker.window = worker;

async function load(skulptUrl: string, stdlibUrl: string) {
  for (const url of [skulptUrl, stdlibUrl]) (0, eval)(await (await fetch(url)).text());
  Sk = worker.Sk;
}

async function run(id: number, code: string, runMs: number, yieldMs: number) {
  stopped = false;
  Sk.configure({
    output: (text: string) => post({ type: 'out', text }),
    // input() waits for the page's answer: Skulpt suspends the run on a promise
    inputfun: (prompt: string) => {
      post({ type: 'input', prompt });
      return new Promise<string>((resolve, reject) => {
        answer = (text) => { Sk.execStart = Date.now(); resolve(text); }; // (the time spent waiting for the person is not the code's)
        rejectAnswer = reject;
      });
    },
    read: (x: string) => {
      if (Sk.builtinFiles === undefined || Sk.builtinFiles['files'][x] === undefined) throw `File not found: '${x}'`;
      return Sk.builtinFiles['files'][x];
    },
    __future__: Sk.python3,
    execLimit: runMs,
    yieldLimit: yieldMs, // (the run gives this thread a turn this often, which is when a stop or an answer can arrive)
    timeoutMsg: () => (stopped ? 'Stopped.' : 'Program exceeded run time limit.'),
  });
  let error: string | null = null;
  try {
    await Sk.misceval.asyncToPromise(() => Sk.importMainWithBody('<stdin>', false, code, true));
  } catch (err: any) {
    error = String(err);
  }
  post({ type: 'done', id, error, stopped });
}

worker.onmessage = async (event: MessageEvent) => {
  const m = event.data;
  if (m.type === 'init') {
    try { await load(m.skulptUrl, m.stdlibUrl); post({ type: 'ready' }); } catch (e) { post({ type: 'failed', message: String(e) }); }
  } else if (m.type === 'run') void run(m.id, m.code, m.runMs, m.yieldMs ?? 50);
  else if (m.type === 'answer') { const a = answer; answer = null; rejectAnswer = null; a?.(m.text); }
  else if (m.type === 'cancel') { const r = rejectAnswer; answer = null; rejectAnswer = null; r?.(new Error('KeyboardInterrupt')); }
  else if (m.type === 'interrupt') { stopped = true; if (Sk) Sk.execLimit = 1; } // (the limit passes at once: Skulpt ends the run with its time-out error, which says "Stopped.")
};
