import { MSG, postToPage, type OutputPayload } from '../protocol';
import { THEME_KEY } from '../theme';
import { CHECKS, DEFAULT_LOAD, parseLoad, type Check } from './setup-load';

// The setup page of PythonCodepad (public/setup.html, served at <folder>/setup): loads what a release needs into the browser and reports each step, so a school network that refuses some connections is found
// before a test and not during it (docs/SETUP-CHECK.md). `files` fetches every file in the folder's files.json and asks the browser whether it kept them; each Python engine is started in a
// frame of the pad itself and runs a statement, the way the page's start check does; the first stays on the page as an example pad, with an example code image above it. The checks run are the ones in `load` (setup-load.ts). A browser keeps files for the page that
// asked, so this is run in the course page (the quiz script's data-preload puts it there); opened on its own it still reports what this network allows. When framed, it tells the page how it went.

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const el = (tag: string, text?: string, className?: string) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (className) e.className = className;
  return e;
};
const lastLine = (text: string) => text.trim().split('\n').pop() || '';
const STATES = { done: 'passed', failed: 'failed', working: 'running', waiting: 'waiting' } as const;
type State = keyof typeof STATES;

// The page wears the pad's theme (Settings in the pad: dark, light or high contrast), kept in this browser under the same key. Until one has been chosen it follows the computer's
// light or dark setting. (The example pad below is the pad itself, which is dark until its own Settings say otherwise.)
let theme: string | null = null;
try { theme = localStorage.getItem(THEME_KEY); } catch { /* none saved */ }
if (!theme && matchMedia('(prefers-color-scheme: light)').matches) theme = 'light';
if (theme === 'light' || theme === 'hc') document.documentElement.classList.add(`theme-${theme}`);

const query = new URLSearchParams(location.search);
const load = query.get('load') || DEFAULT_LOAD;
const results = new Map<string, { ok: boolean; detail: string }>();
let running = false;

// --- The table of checks ---
/** One row: returns a function that changes its state (and the tag above that shows the same check). */
function row(id: string, label: string) {
  const body = ($('checks') as HTMLTableElement).tBodies[0];
  let tr = body.querySelector<HTMLTableRowElement>(`[data-check="${id}"]`);
  if (!tr) {
    tr = document.createElement('tr');
    tr.setAttribute('data-check', id);
    tr.append(el('td', label), el('td', '', 'state'), el('td'));
    body.append(tr);
  }
  const tag = document.querySelector(`#core .tag[data-core="${id}"]`);
  const line = tr;
  return (state: State, detail = '') => {
    tag?.setAttribute('data-state', state);
    line.setAttribute('data-state', state);
    line.cells[1].textContent = STATES[state];
    line.cells[2].textContent = detail;
    if (state === 'done' || state === 'failed') results.set(id, { ok: state === 'done', detail });
  };
}

const withTimeout = <T>(promise: Promise<T>, ms: number, what: string) => new Promise<T>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`${what} timed out`)), ms);
  promise.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
});

// --- files: every file of the folder, fetched, then asked for from the browser's store alone ---
async function runFiles(check: Check) {
  const mark = row(check.id, check.label);
  mark('working');
  const listBody = ($('files') as HTMLTableElement).tBodies[0];
  listBody.replaceChildren();
  let paths: string[];
  try {
    const response = await fetch('files.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(String(response.status));
    paths = ((await response.json()).files as { path: string }[]).map((f) => f.path);
  } catch {
    $('filesBox').hidden = true;
    mark('failed', 'No list of files for this version (the check needs version 1.2.0 or later)');
    return;
  }
  $('filesBox').hidden = false;
  const rows = new Map<string, HTMLTableRowElement>();
  for (const path of paths) {
    const tr = document.createElement('tr');
    tr.append(el('td', path, 'mono'), el('td', 'waiting'));
    listBody.append(tr);
    rows.set(path, tr);
  }
  const missing: string[] = [];
  let next = 0;
  let done = 0;
  const fetcher = async () => {
    while (next < paths.length) {
      const path = paths[next++];
      const tr = rows.get(path)!;
      try {
        const res = await fetch(path);
        if (!res.ok) throw new Error(path);
        await res.arrayBuffer();
        tr.cells[1].textContent = 'loaded';
      } catch {
        missing.push(path);
        tr.cells[1].textContent = 'not loaded';
        tr.setAttribute('data-state', 'failed');
      }
      $('filesCount').textContent = `(${++done} of ${paths.length})`;
      mark('working', `${done} of ${paths.length} fetched`);
    }
  };
  await Promise.all([fetcher(), fetcher(), fetcher(), fetcher()]);
  if (missing.length) {
    mark('failed', `${missing.length} of ${paths.length} not loaded (${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ', …' : ''})`);
    return;
  }
  let kept = 0;
  try {
    for (const path of paths) {
      const cached = await fetch(path, { cache: 'only-if-cached', mode: 'same-origin' });
      if (cached.ok) kept++;
      rows.get(path)!.cells[1].textContent = cached.ok ? 'loaded, stored' : 'loaded, not stored';
    }
  } catch {
    mark('done', `${paths.length} loaded; this browser cannot report whether they are stored`);
    return;
  }
  if (kept === paths.length) mark('done', `${paths.length} loaded, ${kept} stored`);
  else mark('failed', `${paths.length} loaded, only ${kept} stored (a browser setting may clear stored files)`);
}

// --- the code image: drawn by code-images.js, the script of the folder that a course page loads (docs/CODE-IMAGE.md), from the payload the pad's code-image addresses use ---
const EXPECTED = 'ok';
const PAYLOAD = btoa(`print("${EXPECTED}")`).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); // (base64url, as in the start check)
async function runImage(check: Check) {
  const mark = row(check.id, check.label);
  mark('working');
  const holder = $('image');
  holder.removeAttribute('data-rendered');
  holder.setAttribute('data-code-image', `${PAYLOAD}&alt=${encodeURIComponent(`Example code: print("${EXPECTED}")`)}`);
  document.querySelector('script[data-code-images]')?.remove(); // (loaded again each run: the check is of the file, not of a copy this page already holds)
  const script = document.createElement('script');
  script.setAttribute('data-code-images', '');
  script.src = 'code-images.js';
  try {
    await withTimeout(new Promise<void>((resolve, reject) => {
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('code-images.js did not load'));
      document.head.append(script);
    }), 30000, 'code-images.js');
    if (holder.querySelector('canvas')) mark('done');
    else mark('failed', 'code-images.js loaded but the example code was not drawn');
  } catch (error) {
    mark('failed', (error as Error).message);
  }
}

// --- an engine: the pad in a hidden frame runs a statement and says what it printed ---
async function runEngine(check: Check) {
  const mark = row(check.id, check.label);
  mark('working');
  const frame = document.createElement('iframe');
  frame.title = check.label;
  frame.src = `./?autorun=true&shareOutput=true${check.engine ? `&${check.engine}` : ''}#b=${PAYLOAD}`;
  $(check.show ? 'pad' : 'panel').append(frame);
  try {
    const result = await withTimeout(new Promise<OutputPayload>((resolve) => {
      window.addEventListener('message', function listen(e: MessageEvent) {
        if (e.source !== frame.contentWindow || !e.data || e.data.type !== MSG.PYCOPAD_OUTPUT) return;
        window.removeEventListener('message', listen);
        resolve(e.data.payload || { text: '', error: 'No result' });
      });
    }), 90000, `${check.label} start`);
    if (result.error) mark('failed', lastLine(result.error));
    else if (result.text !== EXPECTED) mark('failed', `printed "${result.text}", not "${EXPECTED}"`);
    else mark('done');
  } catch (error) {
    mark('failed', (error as Error).message);
  } finally {
    if (!check.show) frame.remove(); // (a worker ends with its frame)
  }
}

// --- The summary ---
function problemText(id: string, detail: string) {
  const label = CHECKS.find((c) => c.id === id)?.label ?? id;
  const text = detail.replace(/\s+/g, ' ');
  return `${label} did not pass${text ? `: ${text.length > 140 ? `${text.slice(0, 140)}…` : text}` : '.'}`;
}

function summarise() {
  const failed = [...results].filter(([, r]) => !r.ok);
  $('problems').replaceChildren(...(running ? [] : failed.map(([id, r]) => el('li', problemText(id, r.detail)))));
  $('summary').textContent = running ? 'Running.' : failed.length ? `${failed.length} check${failed.length === 1 ? '' : 's'} reported a problem.` : 'All checks passed.';
  document.body.setAttribute('data-setup-state', running ? 'running' : failed.length ? 'failed' : 'done');
  if (!running && window.parent !== window) {
    postToPage({ type: MSG.PYCOPAD_SETUP, payload: { ok: failed.length === 0, checks: [...results].map(([id, r]) => ({ id, ok: r.ok, detail: r.detail })) } });
  }
}

async function run() {
  if (running) return;
  running = true;
  ($('start') as HTMLButtonElement).disabled = true;
  ($('checks') as HTMLTableElement).tBodies[0].replaceChildren();
  results.clear();
  const asked = parseLoad(load);
  $('pad').replaceChildren(); // (the example pad of the run before)
  $('image').replaceChildren();
  $('example').hidden = !asked.some((a) => a.error === null && (a.check.id === 'image' || a.check.show));
  const shown = asked.filter((a) => a.check.id !== 'files'); // (the program files are a detail: their table is under Technical details, and a failure shows in the summary)
  $('core').parentElement!.hidden = shown.length === 0;
  $('core').replaceChildren(...shown.map((a) => {
    const tag = el('span', a.check.label, 'tag');
    tag.setAttribute('data-core', a.check.id);
    tag.setAttribute('data-state', a.error ? 'failed' : 'waiting');
    return tag;
  }));
  summarise();
  for (const { check, error } of asked) {
    if (error) row(check.id, check.id)('failed', error);
    else if (check.id === 'files') await runFiles(check);
    else if (check.id === 'image') await runImage(check);
    else await runEngine(check);
  }
  running = false;
  ($('start') as HTMLButtonElement).disabled = false;
  summarise();
}

// --- The title, and the page to embed ---
async function showVersion() {
  let name = (location.pathname.match(/\/(v[\w.-]+|latest(?:-rc)?)\/setup(?:\.html)?$/) || [])[1] || '';
  try {
    const response = await fetch('version.json', { cache: 'no-cache' });
    const found = response.ok ? await response.json() : null;
    if (found && typeof found.version === 'string') name = `v${found.version}${name && name !== `v${found.version}` ? ` (${name})` : ''}`;
  } catch { /* the folder's name stands */ }
  if (name) $('title').textContent = `PythonCodepad Setup (${name})`;
}

$('copy').addEventListener('click', () => {
  const url = new URL(location.href);
  url.search = new URLSearchParams({ load }).toString();
  const html = `<iframe src="${url.href}" title="PythonCodepad setup check" style="width:100%;height:420px;border:1px solid #888"></iframe>`;
  const box = $('embed') as HTMLTextAreaElement;
  box.value = html;
  box.style.display = 'block';
  box.select();
  navigator.clipboard?.writeText(html).then(() => { $('copy').textContent = 'Copied'; }, () => { $('copy').textContent = 'Copy iframe HTML (select it below)'; });
});
$('start').addEventListener('click', () => { void run(); });

// The height the page needs, told to the page that holds it (which sets its frame to it): the body's own box, followed as it changes
if (window.parent !== window && typeof ResizeObserver !== 'undefined') {
  let last = 0;
  new ResizeObserver(() => requestAnimationFrame(() => {
    const height = Math.ceil(document.body.getBoundingClientRect().height);
    if (height >= 40 && Math.abs(height - last) >= 2) { last = height; postToPage({ type: MSG.SYNC_HEIGHT, payload: { height } }); }
  })).observe(document.body);
}

void showVersion();
if (query.get('start') !== '0') void run();
