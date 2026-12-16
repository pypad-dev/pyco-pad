import './style.css';
import { Editor } from './editor';
import { CmEditor } from './cm-editor';
import type { CodeEditor } from './code-editor';
import { Runner } from './runner';
import { SkulptPageKernel } from './kernel/skulpt-page';
import { SkulptWorkerKernel } from './kernel/skulpt-worker-kernel';
import { AnswerPanel } from './answer-panel';
import { setupEditMenu } from './edit-menu';
import { setupFileBar } from './file-bar';
import { filesEnabled } from './files';
import { setupNoticeClose } from './notice';
import { setupCodeFromAddress, setupShare } from './share-link';
import { setupSavedVersions } from './saved-versions';
import { setupHostLink } from './host-link';
import { setupSettings } from './settings';
import { setupFrameHeight } from './frame-height';
import { readAddress } from './address';
import { MSG, postToPage } from './protocol';

// The pad's starting point: it reads the address, makes the editor, the Python runner and the answer panel, and hands them to the parts that each do one job
// (settings.ts, saved-versions.ts, host-link.ts, share-link.ts, frame-height.ts, edit-menu.ts). Nothing else is decided here.

// --- The address (docs/PROTOCOL.md): options after ? or after # (address.ts) ---
// editor=cm6 chooses the CodeMirror 6 editor (docs/EDITOR.md); sync=true means the pad frames an answer box; safeMode and rows are for the page that frames it.
// Two options for a page that frames the pad: autorun runs the code once it has loaded (a check that Python works), and shareOutput tells the page how each
// run ended, as { type: 'PYCOPAD_OUTPUT', payload: { text, error } }. A pad says nothing to its page unless asked. Notes and saved output only mean something
// when there is an answer to save them with.
const urlParams = readAddress().options;
const isSyncEnabled = urlParams.get('sync') === 'true';
const isSafeModeVisible = urlParams.get('safeMode') === 'true';
const targetRows = parseInt(urlParams.get('rows') || '0', 10);
const autorun = urlParams.get('autorun') === 'true';
const shareOutput = urlParams.get('shareOutput') === 'true' && window.parent !== window;

// the CODE bar (open, save, rename) and the menu items for it: not for a pad that holds an answer box, and not in a frame unless files=true (files.ts)
const filesOn = filesEnabled(urlParams, window.self === window.top);
const hint = filesOn ? '# write python code here, or drop a .py file' : undefined; // (where files can be opened, the empty editor says so)
const editor: CodeEditor = urlParams.get('editor') === 'cm6' ? new CmEditor(hint) : new Editor(hint);
// kernel=worker runs Python in a worker (docs/KERNEL.md): Run becomes Stop while the code runs, and a program that never ends can be stopped
const runner = new Runner(urlParams.get('kernel') === 'worker' ? new SkulptWorkerKernel() : new SkulptPageKernel());
const panel = new AnswerPanel(editor, runner, {
  notes: isSyncEnabled && urlParams.get('notes') === 'true',
  output: isSyncEnabled && urlParams.get('saveOutput') === 'true',
});

if (isSyncEnabled) document.body.classList.add('is-sync-enabled');
if (window.self !== window.top) document.body.classList.add('is-embedded');
document.getElementById('safe-mode-container')!.style.display = isSafeModeVisible ? 'flex' : 'none';

setupCodeFromAddress(editor);
const fileBar = setupFileBar(editor, filesOn, () => runner.reset());
setupShare(editor, isSyncEnabled, () => fileBar?.name() ?? null);
setupEditMenu(editor, undefined, fileBar);
setupNoticeClose();

const frameHeight = setupFrameHeight(targetRows);
const settings = setupSettings(editor, (pt) => frameHeight.notify(pt), isSyncEnabled);
const { remember } = setupSavedVersions(editor, panel, isSyncEnabled, settings.close);
if (isSyncEnabled) setupHostLink(editor, panel, remember);

// Run, and Stop while the code runs (where the engine can be stopped: it runs in a worker)
const run = () => {
  remember('run');
  panel.beforeRun();
  runner.runCode(editor.getValue());
};
const runButton = document.getElementById('btn-run') as HTMLButtonElement;
const runLabel = runButton.innerHTML;
const runTitle = runButton.title;
runner.onRunningChange = (running) => {
  if (!runner.canStop) return;
  runButton.classList.toggle('is-stop', running);
  runButton.innerHTML = running ? '\u25A0 Stop' : runLabel;
  runButton.title = running ? 'Stop the code' : runTitle;
};
runButton.addEventListener('click', () => (runner.isRunning && runner.canStop ? runner.stop() : run()));
if (shareOutput) runner.onRunEnd = (result) => postToPage({ type: MSG.PYCOPAD_OUTPUT, payload: result });
if (autorun) run();
