import type { CodeEditor } from './code-editor';
import type { AnswerPanel } from './answer-panel';
import { requestContext } from './context';
import { HistoryStore, type Reason } from './history';
import { setupHistoryBar } from './history-bar';

const $ = (id: string) => document.getElementById(id) as HTMLElement;

// Saved versions (docs/HISTORY.md). Versions of the answer are kept in this browser, under the question's own key, which the page that frames the pad gives (context.ts).
// They are taken when the answer opens, on each Run, when the page is left, as the student works (every 30 seconds, if it changed) and before a restore or a display repair.
// Nothing is kept for a pad that has no such page, or when the browser will not keep anything. `remember(reason)` takes one; `closeSettings` is for the Settings button that opens the viewer.
export function setupSavedVersions(editor: CodeEditor, panel: AnswerPanel, hasAnswerBox: boolean, closeSettings: () => void) {
  let store: HistoryStore | null = null;
  const waiting: Array<{ text: string; reason: Reason }> = []; // taken before the page said which question this is

  function remember(reason: Reason) {
    const text = panel.snapshot();
    if (!store) {
      if (waiting.length < 5) waiting.push({ text, reason });
      return;
    }
    if (!text.trim() && store.list().length === 0) return; // nothing to recover yet
    store.record(text, reason);
  }

  const runButton = $('btn-run') as HTMLButtonElement;
  const bar = setupHistoryBar({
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
    },
  }, () => store);

  if (hasAnswerBox && window.parent !== window) {
    requestContext(window.parent, (key) => {
      let candidate: HistoryStore | null = null;
      try { candidate = new HistoryStore(localStorage, key); } catch { /* storage blocked */ }
      if (!candidate || !candidate.available()) return;
      candidate.pruneStale();
      store = candidate;
      for (const early of waiting.splice(0)) store.record(early.text, early.reason);
      $('history-open').hidden = false; // the button only shows where there is something to show
    });
    setInterval(() => remember('timer'), 30_000);
    window.addEventListener('pagehide', () => remember('leave'));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') remember('leave'); });
  }

  // The Settings button closes Settings and opens the viewer on the newest saved version. It is not remembered between page loads.
  $('history-open').addEventListener('click', () => {
    closeSettings();
    bar.open();
  });

  return { remember };
}
