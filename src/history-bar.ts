import type { HistoryStore, Reason, Snapshot } from './history';
import { showNotice } from './notice';

/** What the saved versions viewer needs of the pad. */
export interface BarHost {
  readonly isReadOnly: boolean;
  /** The code as it is now, which the arrows can step up to from the newest saved version. */
  current(): string;
  /** Puts this text back as the answer, taking the current one as a version first so a restore can be undone; the page saves it. */
  restore(text: string): void;
  /** An earlier version is being shown (or no longer is): the pad does not run code meanwhile, and switches the code box off. */
  onViewing?(viewing: boolean): void;
}

const REASONS: Record<Reason, string> = {
  load: 'when it opened',
  run: 'when you ran it',
  leave: 'when you left',
  timer: 'saved as you worked',
  repair: 'after the display was repaired',
  restore: 'before a restore',
};

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

// The saved versions viewer (docs/HISTORY.md), opened from Settings (See saved history). It is one blue bar across the whole pad, code and output: arrows, "Previous version:
// 08:30:34 (2 of 9)", Restore and Back. It opens on the newest saved version, shown read-only over the code; the arrows step to older ones and back up to newer ones and the current code, and Back (or Escape)
// closes it. The version's text can be selected and copied. The code underneath, and what is saved to Moodle, are not touched until Restore puts a version back, and the
// pad switches the code box off meanwhile (onViewing), so nothing typed can land in text that is not on show.
export function setupHistoryBar(host: BarHost, getStore: () => HistoryStore | null) {
  const banner = $('history-banner');
  const panel = $('history-panel');
  const view = $('history-view');
  const label = $('hist-label');
  const labelText = $('hist-label-text');
  const labelTime = $('hist-label-time');
  const labelCount = $('hist-label-count');
  const older = $('hist-banner-older') as HTMLButtonElement;
  const newer = $('hist-banner-newer') as HTMLButtonElement;
  const restore = $('hist-restore') as HTMLButtonElement;
  const back = $('hist-back') as HTMLButtonElement;

  let versions: Snapshot[] = [];
  let index = 0; // which is shown: 0 is the current code, 1 the newest saved version, and so on
  let viewing = false;

  const show = (i: number) => {
    index = i;
    const v = i > 0 ? versions[i - 1] : null;
    view.textContent = v ? v.text : host.current();
    view.scrollTop = 0;
    labelText.textContent = v ? 'Previous version:' : 'Current version';
    labelTime.textContent = v ? time(v.at) : '';
    labelCount.textContent = v ? `(${i} of ${versions.length})` : '';
    label.title = v ? REASONS[v.reason] : 'the code as it is now';
    banner.hidden = false;
    panel.hidden = false;
    restore.hidden = host.isReadOnly || !v; // (the current code is already in place)
    older.disabled = i >= versions.length;
    newer.disabled = i <= 0;
    if (!viewing) {
      viewing = true;
      host.onViewing?.(true);
    }
  };

  const close = () => {
    const was = viewing;
    viewing = false;
    banner.hidden = true;
    panel.hidden = true;
    view.textContent = '';
    if (was) host.onViewing?.(false);
  };

  older.addEventListener('click', () => show(Math.min(index + 1, versions.length)));
  newer.addEventListener('click', () => show(Math.max(index - 1, 0)));
  back.addEventListener('click', close);
  restore.addEventListener('click', () => {
    const v = versions[index - 1];
    if (!v || host.isReadOnly) return;
    host.restore(v.text);
    versions = getStore()?.list() ?? [];
    close();
    // (the code from before was kept as the newest version: say which, so it can be found)
    showNotice(`Restored the version from ${time(v.at)}. Your code from before is saved as ${versions[0] ? time(versions[0].at) : 'a version'}.`, 8000);
  });
  for (const place of [banner, panel]) {
    place.addEventListener('keydown', (e) => { if (e.key === 'Escape' && viewing) { e.preventDefault(); close(); } });
  }

  return {
    /** Opens on the newest saved version; says so, and shows nothing, when there are none. */
    open(): boolean {
      versions = getStore()?.list() ?? [];
      if (!versions.length) {
        showNotice('No saved history yet.');
        return false;
      }
      show(1);
      older.focus();
      return true;
    },
    close,
    isOpen: () => viewing,
  };
}
