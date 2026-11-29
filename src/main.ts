import './style.css';
import { Editor } from './editor';
import { CmEditor } from './cm-editor';
import type { CodeEditor } from './code-editor';
import { SkulptRunner } from './skulpt-runner';
import { AnswerPanel } from './answer-panel';
import { setupEditMenu } from './edit-menu';
import { setupNoticeClose } from './notice';
import { setupCodeFromAddress, setupShare } from './share-link';
import { setupSavedVersions } from './saved-versions';
import { setupHostLink } from './host-link';
import { setupSettings } from './settings';
import { setupFrameHeight } from './frame-height';

// The pad's starting point: it reads the address, makes the editor, the Python runner and the answer panel, and hands them to the parts that each do one job
// (settings.ts, saved-versions.ts, host-link.ts, share-link.ts, frame-height.ts, edit-menu.ts). Nothing else is decided here.

// --- The address (docs/PROTOCOL.md) ---
// editor=cm6 chooses the CodeMirror 6 editor (docs/EDITOR.md); sync=true means the pad frames an answer box; safeMode and rows are for the page that frames it.
// Two options for a page that frames the pad: autorun runs the code once it has loaded (a check that Python works), and shareOutput tells the page how each
// run ended, as { type: 'PYCOPAD_OUTPUT', payload: { text, error } }. A pad says nothing to its page unless asked. Notes and saved output only mean something
// when there is an answer to save them with.
const urlParams = new URLSearchParams(window.location.search);
const isSyncEnabled = urlParams.get('sync') === 'true';
const isSafeModeVisible = urlParams.get('safeMode') === 'true';
const targetRows = parseInt(urlParams.get('rows') || '0', 10);
const autorun = urlParams.get('autorun') === 'true';
const shareOutput = urlParams.get('shareOutput') === 'true' && window.parent !== window;

const editor: CodeEditor = urlParams.get('editor') === 'cm6' ? new CmEditor() : new Editor();
const runner = new SkulptRunner();
const panel = new AnswerPanel(editor, runner, {
  notes: isSyncEnabled && urlParams.get('notes') === 'true',
  output: isSyncEnabled && urlParams.get('saveOutput') === 'true',
});

if (isSyncEnabled) document.body.classList.add('is-sync-enabled');
if (window.self !== window.top) document.body.classList.add('is-embedded');
document.getElementById('safe-mode-container')!.style.display = isSafeModeVisible ? 'flex' : 'none';

setupCodeFromAddress(editor);
setupShare(editor, isSyncEnabled);
setupEditMenu(editor);
setupNoticeClose();

const frameHeight = setupFrameHeight(targetRows);
const settings = setupSettings(editor, (pt) => frameHeight.notify(pt));
const { remember } = setupSavedVersions(editor, panel, isSyncEnabled, settings.close);
if (isSyncEnabled) setupHostLink(editor, panel, remember);

// Run
const run = () => {
  remember('run');
  panel.beforeRun();
  runner.runCode(editor.getValue());
};
document.getElementById('btn-run')?.addEventListener('click', run);
if (shareOutput) runner.onRunEnd = (result) => window.parent.postMessage({ type: 'PYCOPAD_OUTPUT', payload: result }, '*');
if (autorun) run();
