import type { HistoryStore, Reason, Snapshot } from './history';
import { showNotice } from './notice';

/** What the bar needs of the pad. */
export interface BarHost {
  readonly isReadOnly: boolean;
  /** Puts this text back as the answer, taking the current one as a version first so a restore can be undone; the page saves it. */
  restore(text: string): void;
  /** The bar is showing an earlier version (or has stopped): the pad does not run code meanwhile. */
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

// The saved versions bar (docs/HISTORY.md): one line at the bottom of the pad, opened from Settings (See saved history): arrows, a select of times ("Latest", then each version's time) and Close.
// A version chosen is shown read-only over the code, and a blue bar across the whole pad (code and output) says "Previous version: 08:30:34", with arrows, Restore and Back. The version's
// text can be selected and copied. The code underneath, and what is saved to Moodle, are not touched until Restore puts it back, and the code box is switched off meanwhile,
// so nothing typed can land in text that is not on show.
export function setupHistoryBar(host: BarHost, getStore: () => HistoryStore | null) {
  const bar = $('history-bar');
  const banner = $('history-banner');
  const panel = $('history-panel');
  const view = $('history-view');
  const label = $('hist-label');
  const labelText = $('hist-label-text');
  const labelTime = $('hist-label-time');
  const select = $('hist-select') as HTMLSelectElement;
  const olderButtons = [$('hist-older'), $('hist-banner-older')] as HTMLButtonElement[]; // (one in the bar, one in the blue bar)
  const newerButtons = [$('hist-newer'), $('hist-banner-newer')] as HTMLButtonElement[];
  const restore = $('hist-restore') as HTMLButtonElement;
  const back = $('hist-back') as HTMLButtonElement;
  const closeButton = $('hist-close');
  const editing = $('editing');

  let versions: Snapshot[] = [];
  let viewing = false;

  const position = () => select.selectedIndex; // 0 is the latest (the code as it is now); 1 the newest version; and so on, older
  const setOlder = (enabled: boolean) => olderButtons.forEach((b) => { b.disabled = !enabled; });
  const setNewer = (enabled: boolean) => newerButtons.forEach((b) => { b.disabled = !enabled; });

  const refresh = () => {
    if (viewing) return; // (the list stays still while one is open; new versions show when it is closed)
    versions = getStore()?.list() ?? [];
    select.replaceChildren();
    const latest = document.createElement('option');
    latest.textContent = 'Latest';
    select.append(latest);
    for (const v of versions) {
      const option = document.createElement('option');
      option.textContent = time(v.at);
      option.title = REASONS[v.reason]; // (shown on hover; the blue bar says it when the version is open)
      select.append(option);
    }
    select.selectedIndex = 0;
    setOlder(versions.length > 0);
    setNewer(false);
  };

  const show = (index: number) => {
    if (index <= 0) { returnToLatest(); return; }
    const v = versions[index - 1];
    select.selectedIndex = index;
    view.textContent = v.text;
    view.scrollTop = 0;
    labelText.textContent = 'Previous version:';
    labelTime.textContent = time(v.at);
    label.title = REASONS[v.reason];
    banner.hidden = false;
    panel.hidden = false;
    restore.hidden = host.isReadOnly;
    setOlder(index < versions.length);
    setNewer(true);
    if (!viewing) {
      viewing = true;
      editing.toggleAttribute('inert', true); // (no focus, no typing into the code that is not on show)
      host.onViewing?.(true);
    }
  };

  function returnToLatest() {
    const wasViewing = viewing;
    viewing = false;
    banner.hidden = true;
    panel.hidden = true;
    view.textContent = '';
    editing.toggleAttribute('inert', false);
    refresh();
    if (wasViewing) host.onViewing?.(false);
  }

  select.addEventListener('change', () => show(position()));
  olderButtons.forEach((b) => b.addEventListener('click', () => show(Math.min(position() + 1, versions.length))));
  newerButtons.forEach((b) => b.addEventListener('click', () => show(position() - 1)));
  back.addEventListener('click', () => returnToLatest());
  restore.addEventListener('click', () => {
    const v = versions[position() - 1];
    if (!v || host.isReadOnly) return;
    host.restore(v.text);
    returnToLatest();
    // (the code from before was kept as the newest version: say which, so it can be found)
    showNotice(`Restored the version from ${time(v.at)}. Your code from before is saved as ${versions[0] ? time(versions[0].at) : 'a version'}.`, 8000);
  });
  closeButton.addEventListener('click', () => api.close());
  for (const place of [bar, banner, panel]) {
    place.addEventListener('keydown', (e) => { if (e.key === 'Escape' && viewing) { e.preventDefault(); returnToLatest(); } });
  }

  const api = {
    open() { bar.hidden = false; refresh(); },
    close() { returnToLatest(); bar.hidden = true; },
    isOpen: () => !bar.hidden,
    /** A new version was kept: show it in the list (unless one is open). */
    refresh,
  };
  return api;
}
