import type { CodeEditor } from './code-editor';
import type { AnswerPanel } from './answer-panel';
import { HostSync } from './host-sync';
import { statusView } from './status';
import type { Reason } from './history';
import type { HostMessage } from './types';

// The link to the page that frames the pad, when it has an answer box (docs/PROTOCOL.md): the pad is read-only until the saved answer has loaded, saves as the student types,
// and goes read-only again if saves stop being acknowledged (host-sync.ts). Messages from the page are read here and handed to HostSync.
export function setupHostLink(editor: CodeEditor, panel: AnswerPanel, remember: (reason: Reason) => void) {
  let openedRemembered = false;
  const ui = (key: string, fallback: string): string => (window as any).IDE_UI_STRINGS?.[key] || fallback;
  const syncStatus = document.getElementById('sync-status') as HTMLElement;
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
    },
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
