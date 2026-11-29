import './style.css';
import { Editor } from './editor';
import { CmEditor } from './cm-editor';
import type { CodeEditor } from './code-editor';
import { SkulptRunner } from './skulpt-runner';
import { HostSync } from './host-sync';
import { AnswerPanel } from './answer-panel';
import { statusView } from './status';
import { decode } from './code-image/format';
import { readVersion } from './version';
import { setupEditMenu } from './edit-menu';
import { setupNoticeClose } from './notice';
import { requestContext } from './context';
import { HistoryStore, type Reason } from './history';
import { setupHistoryBar } from './history-bar';
import { FONT_SIZE_KEY, clampFontSize, ptToPx, readSavedFontSize } from './font-size';
import type { HostMessage } from './types';

declare var LZString: any;

// Which code editor: the textarea editor (the default), or the CodeMirror 6 one with `?editor=cm6` (docs/EDITOR.md).
const urlParams = new URLSearchParams(window.location.search);
const editor: CodeEditor = urlParams.get('editor') === 'cm6' ? new CmEditor() : new Editor();

const loadCodeFromHash = () => {
  const hash = window.location.hash;
  // #b= is the code as plain base64 (see code-image); #c= is compressed, from the Share button
  if (hash.startsWith('#b=')) {
    const code = decode(hash.substring(3));
    if (code) editor.setValue(code);
  } else if (hash.startsWith('#c=')) {
    try {
      if (typeof LZString !== 'undefined') {
        const compressed = hash.substring(3);
        const code = LZString.decompressFromEncodedURIComponent(compressed);
        if (code) {
          editor.setValue(code);
        }
      }
    } catch (e) {
      console.error("Failed to decompress code from URL", e);
    }
  }
};

loadCodeFromHash();
window.addEventListener('hashchange', loadCodeFromHash);
const runner = new SkulptRunner();

const syncStatus = document.getElementById('sync-status') as HTMLElement;

// --- URL PARAMETERS ---
const isSyncEnabled = urlParams.get('sync') === 'true';
const isSafeModeVisible = urlParams.get('safeMode') === 'true';
const targetRows = parseInt(urlParams.get('rows') || '0', 10);
// Notes and saved output only mean something when there is an answer to save them with.
// Two options for a page that frames the pad: autorun runs the code once it has loaded (a check that Python works), and shareOutput tells
// the page how each run ended, as { type: 'PYCOPAD_OUTPUT', payload: { text, error } }. A pad says nothing to its page unless asked.
const autorun = urlParams.get('autorun') === 'true';
const shareOutput = urlParams.get('shareOutput') === 'true' && window.parent !== window;
const answerOptions = {
    notes: isSyncEnabled && urlParams.get('notes') === 'true',
    output: isSyncEnabled && urlParams.get('saveOutput') === 'true'
};
const panel = new AnswerPanel(editor, runner, answerOptions);

// --- SAVED VERSIONS (docs/HISTORY.md) ---
// Versions of the answer are kept in this browser, under the question's own key, which the page that frames the pad gives (context.ts). They are taken when the answer
// opens, on each Run, when the page is left, as the student works (every 30 seconds, if it changed) and before a restore or a display repair. Nothing is
// kept for a pad that has no such page, or when the browser will not keep anything.
let store: HistoryStore | null = null;
const waiting: Array<{ text: string; reason: Reason }> = []; // taken before the page said which question this is
const runButton = document.getElementById('btn-run') as HTMLButtonElement;
const historyBar = setupHistoryBar({
    get isReadOnly() { return panel.isReadOnly; },
    current: () => editor.getValue(),
    restore(text) {
        remember('restore'); // (the code from before stays in the list)
        panel.setValue(text);
        panel.onChange(); // saves it
    },
    onViewing(viewing) {
        runButton.disabled = viewing; // (Run would run the code underneath, not the version on view)
        document.body.classList.toggle('viewing-history', viewing);
        editor.setInert(viewing); // (no focus, no typing into the code that is not on show)
    }
}, () => store);

function remember(reason: Reason) {
    const text = panel.snapshot();
    if (!store) {
        if (waiting.length < 5) waiting.push({ text, reason });
        return;
    }
    if (!text.trim() && store.list().length === 0) return; // nothing to recover yet
    store.record(text, reason);
}

if (isSyncEnabled && window.parent !== window) {
    requestContext(window.parent, (key) => {
        let candidate: HistoryStore | null = null;
        try { candidate = new HistoryStore(localStorage, key); } catch { /* storage blocked */ }
        if (!candidate || !candidate.available()) return;
        candidate.pruneStale();
        store = candidate;
        for (const early of waiting.splice(0)) store.record(early.text, early.reason);
        (document.getElementById('history-open') as HTMLElement).hidden = false; // the button only shows where there is something to show
    });
    setInterval(() => remember('timer'), 30_000);
    window.addEventListener('pagehide', () => remember('leave'));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') remember('leave'); });
}

if (isSyncEnabled) {
    document.body.classList.add('is-sync-enabled');
}

if (window.self !== window.top) {
    document.body.classList.add('is-embedded');
}

if (isSafeModeVisible) {
    document.getElementById('safe-mode-container')!.style.display = 'flex';
} else {
    document.getElementById('safe-mode-container')!.style.display = 'none';
}

// UI Setup
const run = () => {
    remember('run');
    panel.beforeRun();
    runner.runCode(editor.getValue());
};
document.getElementById('btn-run')?.addEventListener('click', run);
if (shareOutput) runner.onRunEnd = (result) => window.parent.postMessage({ type: 'PYCOPAD_OUTPUT', payload: result }, '*');
if (autorun) run();

const btnShare = document.getElementById('btn-share');
if (isSyncEnabled && btnShare) {
    btnShare.style.display = 'none';
}
btnShare?.addEventListener('click', () => {
    if (isSyncEnabled) return; // double safety
    if (typeof LZString === 'undefined') return;
    const code = editor.getValue();
    const compressed = LZString.compressToEncodedURIComponent(code);
    const url = new URL(window.location.href);
    url.hash = 'c=' + compressed;
    
    navigator.clipboard.writeText(url.href).then(() => {
        const originalContent = btnShare.innerHTML;
        btnShare.innerHTML = '<span style="color:#4ec9b0;font-weight:bold;">Copied!</span>';
        setTimeout(() => {
            btnShare.innerHTML = originalContent;
        }, 2000);
    });
});

// 1. Talk to the host LMS manager. The pad is read-only until the saved answer has loaded and
// goes read-only again if saves stop being acknowledged (see host-sync.ts).
if (isSyncEnabled) {
    let openedRemembered = false;
    const ui = (key: string, fallback: string): string => (window as any).IDE_UI_STRINGS?.[key] || fallback;
    const syncWarning = document.getElementById('sync-warning') as HTMLElement;

    const sync = new HostSync(
        panel,
        (message) => window.parent.postMessage(message, '*'),
        (state) => {
            if ((state === 'ready' || state === 'readonly') && !openedRemembered) { openedRemembered = true; remember('load'); }
            const view = statusView(state, ui);
            syncStatus.textContent = view.text;
            syncWarning.textContent = view.warning;
            syncWarning.hidden = !view.warning;
        }
    );

    window.addEventListener('message', (event: MessageEvent) => {
        let msg: HostMessage;
        if (typeof event.data === 'string') {
            try {
                msg = JSON.parse(event.data);
            } catch {
                return;
            }
        } else {
            msg = event.data;
        }
        if (!msg || typeof msg !== 'object') return;
        sync.handleMessage(msg);
    });

    editor.onInput(() => sync.notifyInput());
    panel.onChange = () => sync.notifyInput();
    editor.onRepaired = () => { remember('repair'); sync.notifyInput(); }; // what is shown is what is saved

    sync.start();
}

// --- SETTINGS UI & PERSISTENCE ---
const btnConfig = document.getElementById('btn-config') as HTMLButtonElement;
const settingsModal = document.getElementById('settings-modal') as HTMLElement;
const btnCloseSettings = document.getElementById('btn-close-settings') as HTMLButtonElement;
const themeSelect = document.getElementById('theme-select') as HTMLSelectElement;
const btnFontInc = document.getElementById('btn-font-inc') as HTMLButtonElement;
const btnFontDec = document.getElementById('btn-font-dec') as HTMLButtonElement;
const fontSizeDisplay = document.getElementById('font-size-display') as HTMLElement;

// 1. Theme Persistence
function applyTheme(theme: string) {
    // on the page as well as the body, so the corners and edges outside the body take the theme's background too
    for (const el of [document.documentElement, document.body]) {
        el.classList.remove('theme-light', 'theme-hc');
        if (theme === 'light') el.classList.add('theme-light');
        else if (theme === 'hc') el.classList.add('theme-hc');
    }
    themeSelect.value = theme;
    // The page that frames the pad paints its frame behind the pad's rounded corners: tell it this theme's background, so no edge is left in another theme's colour.
    if (window.parent !== window) {
        const background = getComputedStyle(document.body).backgroundColor;
        window.parent.postMessage({ type: 'PYCOPAD_THEME', payload: { background } }, '*');
    }
}

let savedTheme = 'dark';
try {
    savedTheme = localStorage.getItem('py_ide_theme') || 'dark';
} catch (e) {
    console.warn('Cannot read theme from localStorage:', e);
}
applyTheme(savedTheme);

themeSelect.addEventListener('change', () => {
    applyTheme(themeSelect.value);
    try {
        localStorage.setItem('py_ide_theme', themeSelect.value);
    } catch (e) {
        console.warn('Cannot save theme to localStorage:', e);
    }
});

// Plain editor: no syntax colours, the code is the textarea's own text. Kept like the theme.
const plainCheckbox = document.getElementById('plain-editor') as HTMLInputElement;
let savedPlain = false;
try {
    savedPlain = localStorage.getItem('py_ide_plain') === 'true';
} catch (e) {
    console.warn('Cannot read plain editor setting from localStorage:', e);
}
plainCheckbox.checked = savedPlain;
editor.setPlain(savedPlain);
plainCheckbox.addEventListener('change', () => {
    editor.setPlain(plainCheckbox.checked);
    try {
        localStorage.setItem('py_ide_plain', String(plainCheckbox.checked));
    } catch (e) {
        console.warn('Cannot save plain editor setting to localStorage:', e);
    }
});

// Saved versions: the Settings button (shown only where versions are kept, above) closes Settings and opens the viewer on the newest saved version. It is not remembered between page loads.
document.getElementById('history-open')!.addEventListener('click', () => {
    closeSettings();
    historyBar.open();
});

setupEditMenu(editor);
setupNoticeClose();

// 2. Font Size Persistence & Height Scaling
let currentFontSize = readSavedFontSize(localStorage);

function notifyHeightBasedOnRows() {
    // 41px toolbar + 24px code padding + 10px buffer = 75px; the panels no longer have a CODE bar
    const pixelFontSize = ptToPx(currentFontSize);
    const lineHeight = pixelFontSize * 1.5;
    const chromeHeight = 75;
    let neededHeight: number;
    if (targetRows > 0) {
        neededHeight = Math.round(chromeHeight + (targetRows * lineHeight));
    } else {
        const containerEl = document.getElementById('main-container');
        neededHeight = Math.max(350, containerEl ? containerEl.scrollHeight + 40 : 380);
    }
    window.parent.postMessage({
        type: 'SYNC_HEIGHT',
        payload: { height: neededHeight }
    }, '*');
}

let versionRead = false;
btnConfig.addEventListener('click', () => {
    settingsModal.style.display = 'flex';
    themeSelect.focus(); // (so the keyboard is in the panel: Escape closes it, and the focus goes back to the gear)
    if (!versionRead) { // (asked for when first wanted, not on every load)
        versionRead = true;
        readVersion().then((version) => { (document.getElementById('app-version') as HTMLElement).textContent = version; });
    }
});

const closeSettings = () => {
    settingsModal.style.display = 'none';
    btnConfig.focus(); // (it can be opened from the menu too, which is closed by then)
};
btnCloseSettings.addEventListener('click', closeSettings);
settingsModal.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSettings(); });

settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeSettings();
});

// Only a change made with the buttons is saved, so an untouched pad follows whatever the default is.
function updateFontSize(save = false) {
    fontSizeDisplay.textContent = currentFontSize + ' pt';
    document.documentElement.style.setProperty('--editor-font-size', currentFontSize + 'pt');
    if (save) {
        try {
            localStorage.setItem(FONT_SIZE_KEY, String(currentFontSize));
        } catch (e) {
            console.warn('Cannot save font size to localStorage:', e);
        }
    }
    notifyHeightBasedOnRows();
}

function changeFontSize(delta: number) {
    const next = clampFontSize(currentFontSize + delta);
    if (next === currentFontSize) return;
    currentFontSize = next;
    updateFontSize(true);
}

btnFontInc.addEventListener('click', () => changeFontSize(1));
btnFontDec.addEventListener('click', () => changeFontSize(-1));

updateFontSize();
// Notify initial height if rows parameter is set
notifyHeightBasedOnRows();
