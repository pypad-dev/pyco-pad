// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HistoryStore } from '../src/history';
import { setupHistoryBar } from '../src/history-bar';

// The bar, the panel it shows over the code, and the notice line, as index.html has them.
const page = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html');
const MARKUP = ['#history-bar', '#history-banner', '#history-panel', '#edit-notice'].map((selector) => page.querySelector(selector)!.outerHTML).join('') + '<textarea id="editing"></textarea>';

class FakeStorage {
  data = new Map<string, string>();
  get length() { return this.data.size; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
}

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const select = () => $('hist-select') as HTMLSelectElement;
const options = () => Array.from(select().options).map((o) => o.textContent!);
const choose = (index: number) => { select().selectedIndex = index; select().dispatchEvent(new Event('change')); };
// (times are shown the way the browser writes them, so the tests write them the same way)
const at = (minutes: number) => new Date(new Date(2026, 10, 29, 14, 0, 0).getTime() + minutes * 60_000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

let clock: number;
let store: HistoryStore | null;
let host: { isReadOnly: boolean; restore: ReturnType<typeof vi.fn>; onViewing: ReturnType<typeof vi.fn> };
let bar: ReturnType<typeof setupHistoryBar>;

const setup = (withVersions = true) => {
  document.body.innerHTML = MARKUP;
  clock = new Date(2026, 10, 29, 14, 0, 0).getTime();
  store = new HistoryStore(new FakeStorage() as unknown as Storage, 'q1:1_answer', () => clock);
  if (withVersions) {
    store.record('print("hi")\n', 'load');
    clock += 60_000;
    store.record('def f():\n    return 1\n', 'timer');
    clock += 60_000;
    store.record('def f():\n    return 2\n', 'run');
  }
  host = {
    isReadOnly: false,
    // (as the pad does: the code as it is now is kept as a version first, then the version is put back)
    restore: vi.fn(() => { clock += 120_000; store!.record('the code as it was just now', 'restore'); }),
    onViewing: vi.fn(),
  };
  bar = setupHistoryBar(host, () => store);
};
beforeEach(() => { vi.useFakeTimers(); setup(); });
afterEach(() => vi.useRealTimers());

describe('the bar', () => {
  it('is hidden until opened', () => {
    expect($('history-bar').hidden).toBe(true);
    bar.open();
    expect($('history-bar').hidden).toBe(false);
    expect(bar.isOpen()).toBe(true);
  });
  it('is one line: arrows, the select and Close, and nothing else', () => {
    const shown = Array.from($('history-bar').children).map((el) => el.id);
    expect(shown).toEqual(['hist-older', 'hist-select', 'hist-newer', 'hist-close']);
  });
  it('lists Latest, then just the time of each version, newest first', () => {
    bar.open();
    expect(options()).toEqual(['Latest', at(2), at(1), at(0)]);
    expect(select().selectedIndex).toBe(0);
  });
  it('says why a version was taken when it is hovered, not in the list', () => {
    bar.open();
    expect(Array.from(select().options).map((o) => o.title)).toEqual(['', 'when you ran it', 'saved as you worked', 'when it opened']);
  });
  it('has just Latest when there is nothing yet, or no store, with the arrows off', () => {
    setup(false);
    bar.open();
    expect(options()).toEqual(['Latest']);
    expect(($('hist-older') as HTMLButtonElement).disabled).toBe(true);
    store = null;
    expect(() => bar.refresh()).not.toThrow();
  });
});

describe('the blue bar', () => {
  it('has the arrows, which version, Restore and Back, in that order, on the one line', () => {
    expect(Array.from($('history-banner').children).map((el) => el.id)).toEqual(['hist-banner-older', 'hist-banner-newer', 'hist-label', 'hist-restore', 'hist-back']);
  });
  it('is above the code and the output, not inside the code box (so it spans both)', () => {
    expect($('history-banner').contains($('history-view'))).toBe(false);
    expect($('history-panel').contains($('hist-label'))).toBe(false);
  });
  it('steps with its own arrows as the bar\'s do, and both sets are on or off together', () => {
    bar.open();
    choose(1);
    const bannerOlder = $('hist-banner-older') as HTMLButtonElement;
    const bannerNewer = $('hist-banner-newer') as HTMLButtonElement;
    expect(bannerNewer.disabled).toBe(false);
    bannerOlder.click();
    expect(select().selectedIndex).toBe(2);
    expect(($('hist-older') as HTMLButtonElement).disabled).toBe(false);
    bannerOlder.click();
    expect(select().selectedIndex).toBe(3);
    expect(bannerOlder.disabled).toBe(true);
    expect(($('hist-older') as HTMLButtonElement).disabled).toBe(true);
    bannerNewer.click();
    bannerNewer.click();
    bannerNewer.click();
    expect(select().selectedIndex).toBe(0);
    expect($('history-banner').hidden).toBe(true);
  });
});

describe('the code box while a version is shown', () => {
  it('is switched off (inert), so nothing typed can land in code that is not on show, and on again afterwards', () => {
    bar.open();
    expect($('editing').hasAttribute('inert')).toBe(false);
    choose(2);
    expect($('editing').hasAttribute('inert')).toBe(true);
    choose(1);
    expect($('editing').hasAttribute('inert')).toBe(true);
    ($('hist-back') as HTMLButtonElement).click();
    expect($('editing').hasAttribute('inert')).toBe(false);
  });
  it('is on again if the bar is closed while a version is shown, or after a restore', () => {
    bar.open();
    choose(1);
    bar.close();
    expect($('editing').hasAttribute('inert')).toBe(false);
    bar.open();
    choose(2);
    ($('hist-restore') as HTMLButtonElement).click();
    expect($('editing').hasAttribute('inert')).toBe(false);
  });
});

describe('viewing a version', () => {
  it('shows it read-only over the code, with a blue bar across the whole pad naming it: arrows, which version, Restore and Back', () => {
    bar.open();
    choose(2);
    expect($('history-panel').hidden || $('history-banner').hidden).toBe(false);
    expect($('history-view').textContent).toBe('def f():\n    return 1\n');
    expect($('hist-label').textContent).toBe(`Previous version: ${at(1)}`);
    expect($('hist-label-time').textContent).toBe(at(1)); // (its own element: the time is the part that must never be cut off)
    expect($('hist-label').title).toBe('saved as you worked');
    expect($('hist-restore').hidden).toBe(false);
    expect(host.onViewing).toHaveBeenCalledTimes(1);
    expect(host.onViewing).toHaveBeenLastCalledWith(true);
  });
  it('can be selected and copied: it is plain text in the page, not a picture or a box that blocks selecting', () => {
    bar.open();
    choose(1);
    const view = $('history-view');
    expect(view.tagName).toBe('PRE');
    expect(view.getAttribute('contenteditable')).toBeNull();
    expect(view.hasAttribute('tabindex')).toBe(true); // (a keyboard user can reach it and scroll)
    const range = document.createRange();
    range.selectNodeContents(view);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    expect(selection.toString()).toBe('def f():\n    return 2\n');
  });
  it('steps older and newer with the arrows, and stops at the ends', () => {
    bar.open();
    const older = $('hist-older') as HTMLButtonElement;
    const newer = $('hist-newer') as HTMLButtonElement;
    expect(newer.disabled).toBe(true);
    older.click();
    expect(select().selectedIndex).toBe(1);
    older.click();
    older.click();
    expect(select().selectedIndex).toBe(3);
    expect(older.disabled).toBe(true);
    newer.click();
    expect(select().selectedIndex).toBe(2);
    newer.click();
    newer.click(); // back to Latest
    expect(select().selectedIndex).toBe(0);
    expect($('history-panel').hidden && $('history-banner').hidden).toBe(true);
    expect(host.onViewing).toHaveBeenLastCalledWith(false);
  });
  it('goes back to the current code with Back, Escape, or choosing Latest', () => {
    bar.open();
    choose(1);
    ($('hist-back') as HTMLButtonElement).click();
    expect($('history-panel').hidden && $('history-banner').hidden).toBe(true);
    expect(select().selectedIndex).toBe(0);
    choose(1);
    $('history-view').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect($('history-panel').hidden && $('history-banner').hidden).toBe(true);
    choose(1);
    choose(0);
    expect($('history-panel').hidden && $('history-banner').hidden).toBe(true);
    expect(host.onViewing).toHaveBeenLastCalledWith(false);
  });
  it('tells the pad it is viewing once, however many versions are looked at', () => {
    bar.open();
    choose(1);
    choose(2);
    choose(3);
    expect(host.onViewing.mock.calls.filter(([viewing]) => viewing === true)).toHaveLength(1);
  });
  it('keeps the list still while a version is open, and shows new versions when it is closed', () => {
    bar.open();
    choose(1);
    store!.record('newer text', 'run');
    bar.refresh();
    expect(options()).toHaveLength(4);
    ($('hist-back') as HTMLButtonElement).click();
    expect(options()).toHaveLength(5);
  });
});

describe('restoring', () => {
  it('hands the version to the pad, returns to the latest, and says which version came back and where the code from before is kept', () => {
    bar.open();
    choose(3);
    ($('hist-restore') as HTMLButtonElement).click();
    expect(host.restore).toHaveBeenCalledWith('print("hi")\n');
    expect($('history-panel').hidden && $('history-banner').hidden).toBe(true);
    expect($('edit-notice').hidden).toBe(false);
    expect($('edit-notice').textContent).toBe(`Restored the version from ${at(0)}. Your code from before is saved as ${at(4)}.`);
    expect(options()[1]).toBe(at(4)); // (it is the newest in the list)
  });
  it('asks nothing first: restoring is not destructive, because the code from before is kept', () => {
    bar.open();
    choose(2);
    ($('hist-restore') as HTMLButtonElement).click();
    expect(host.restore).toHaveBeenCalledTimes(1); // (no confirmation step in between)
  });
  it('is not offered in a read-only pad', () => {
    host.isReadOnly = true;
    bar.open();
    choose(1);
    expect($('hist-restore').hidden).toBe(true);
    expect($('hist-back').hidden).toBe(false);
  });
});

describe('closing the bar', () => {
  it('Close goes back to the current code if a version is open, and hides the bar', () => {
    bar.open();
    choose(2);
    ($('hist-close') as HTMLButtonElement).click();
    expect($('history-bar').hidden).toBe(true);
    expect($('history-panel').hidden && $('history-banner').hidden).toBe(true);
    expect(host.onViewing).toHaveBeenLastCalledWith(false);
    expect(bar.isOpen()).toBe(false);
  });
  it('can be opened again, from the start (Latest)', () => {
    bar.open();
    choose(2);
    bar.close();
    bar.open();
    expect(select().selectedIndex).toBe(0);
    expect(options()).toHaveLength(4);
  });
});
