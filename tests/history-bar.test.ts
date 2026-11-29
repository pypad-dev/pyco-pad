// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HistoryStore } from '../src/history';
import { setupHistoryBar } from '../src/history-bar';

// The blue bar, the panel it shows over the code, and the notice line, as index.html has them.
const page = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html');
const MARKUP = ['#history-banner', '#history-panel', '#edit-notice'].map((selector) => page.querySelector(selector)!.outerHTML).join('');

class FakeStorage {
  data = new Map<string, string>();
  get length() { return this.data.size; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
}

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const click = (id: string) => ($(id) as HTMLButtonElement).click();
// (times are shown the way the browser writes them, so the tests write them the same way)
const at = (minutes: number) => new Date(new Date(2026, 10, 29, 14, 0, 0).getTime() + minutes * 60_000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const label = () => $('hist-label').textContent!.replace(/\s+/g, ' ').trim();

let clock: number;
let store: HistoryStore | null;
let host: { isReadOnly: boolean; current: () => string; restore: ReturnType<typeof vi.fn>; onViewing: ReturnType<typeof vi.fn> };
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
    current: () => 'code now',
    // (as the pad does: the code as it is now is kept as a version first, then the version is put back)
    restore: vi.fn(() => { clock += 120_000; store!.record('the code as it was just now', 'restore'); }),
    onViewing: vi.fn(),
  };
  bar = setupHistoryBar(host, () => store);
};
beforeEach(() => { vi.useFakeTimers(); setup(); });
afterEach(() => vi.useRealTimers());

describe('the blue bar', () => {
  it('is the one control: arrows, which version, Restore and Back, in that order, on one line', () => {
    expect(Array.from($('history-banner').children).map((el) => el.id)).toEqual(['hist-banner-older', 'hist-banner-newer', 'hist-label', 'hist-restore', 'hist-back']);
  });
  it('is above the code and the output, not inside the code box (so it spans both), and there is no other bar', () => {
    expect($('history-banner').contains($('history-view'))).toBe(false);
    expect(document.getElementById('history-bar')).toBeNull();
    expect(page.getElementById('history-bar')).toBeNull();
  });
  it('is hidden until opened', () => {
    expect($('history-banner').hidden).toBe(true);
    expect($('history-panel').hidden).toBe(true);
    expect(bar.isOpen()).toBe(false);
  });
});

describe('opening', () => {
  it('opens on the newest saved version, read-only over the code, naming it and counting the versions', () => {
    expect(bar.open()).toBe(true);
    expect($('history-banner').hidden).toBe(false);
    expect($('history-panel').hidden).toBe(false);
    expect($('history-view').textContent).toBe('def f():\n    return 2\n');
    expect(label()).toBe(`Previous version: ${at(2)} (1 of 3)`);
    expect($('hist-label').title).toBe('when you ran it');
    expect(host.onViewing).toHaveBeenCalledTimes(1);
    expect(host.onViewing).toHaveBeenLastCalledWith(true);
    expect(bar.isOpen()).toBe(true);
  });
  it('puts the focus on the older arrow, so the keyboard can step at once', () => {
    bar.open();
    expect(document.activeElement).toBe($('hist-banner-older'));
  });
  it('says so, and shows nothing, when there are no saved versions or no store', () => {
    setup(false);
    expect(bar.open()).toBe(false);
    expect($('edit-notice-text').textContent).toBe('No saved history yet.');
    expect($('history-banner').hidden).toBe(true);
    expect(host.onViewing).not.toHaveBeenCalled();
    store = null;
    expect(bar.open()).toBe(false);
  });
  it('shows the versions as they are when it is opened again', () => {
    bar.open();
    click('hist-back');
    store!.record('newer text', 'run');
    bar.open();
    expect($('history-view').textContent).toBe('newer text');
    expect(label()).toContain('(1 of 4)');
  });
});

describe('stepping', () => {
  it('goes to older and newer versions with the arrows, and stops at the ends', () => {
    bar.open();
    expect(($('hist-banner-newer') as HTMLButtonElement).disabled).toBe(false);
    click('hist-banner-older');
    expect($('history-view').textContent).toBe('def f():\n    return 1\n');
    expect(label()).toBe(`Previous version: ${at(1)} (2 of 3)`);
    click('hist-banner-older');
    expect($('history-view').textContent).toBe('print("hi")\n');
    expect(($('hist-banner-older') as HTMLButtonElement).disabled).toBe(true);
    click('hist-banner-older'); // (nothing older: stays)
    expect(label()).toContain('(3 of 3)');
    click('hist-banner-newer');
    expect(label()).toContain('(2 of 3)');
    click('hist-banner-newer');
    expect(label()).toContain('(1 of 3)');
    click('hist-banner-newer'); // (up to the code as it is now)
    expect(label()).toBe('Current version');
    expect($('history-view').textContent).toBe('code now');
    expect(($('hist-banner-newer') as HTMLButtonElement).disabled).toBe(true);
    expect(($('hist-restore') as HTMLButtonElement).hidden).toBe(true); // (nothing to restore: it is in place)
    click('hist-banner-older');
    expect(($('hist-restore') as HTMLButtonElement).hidden).toBe(false);
  });
  it('tells the pad it is viewing once, however many versions are looked at', () => {
    bar.open();
    click('hist-banner-older');
    click('hist-banner-older');
    expect(host.onViewing.mock.calls.filter(([viewing]) => viewing === true)).toHaveLength(1);
  });
  it('can be selected and copied: the version is plain text in the page, not a picture or a box that blocks selecting', () => {
    bar.open();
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
});

describe('closing', () => {
  it('closes with Back, or Escape from the bar or the version, and tells the pad', () => {
    for (const close of [() => click('hist-back'), () => $('history-banner').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })), () => $('history-view').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))]) {
      bar.open();
      close();
      expect($('history-banner').hidden && $('history-panel').hidden).toBe(true);
      expect(host.onViewing).toHaveBeenLastCalledWith(false);
      expect(bar.isOpen()).toBe(false);
    }
  });
  it('does nothing on Escape when it is not open', () => {
    $('history-banner').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(host.onViewing).not.toHaveBeenCalled();
  });
});

describe('restoring', () => {
  it('hands the version to the pad, closes, and says which version came back and where the code from before is kept', () => {
    bar.open();
    click('hist-banner-older');
    click('hist-banner-older');
    click('hist-restore');
    expect(host.restore).toHaveBeenCalledWith('print("hi")\n');
    expect($('history-banner').hidden).toBe(true);
    expect($('edit-notice').hidden).toBe(false);
    expect($('edit-notice-text').textContent).toBe(`Restored the version from ${at(0)}. Your code from before is saved as ${at(4)}.`);
  });
  it('asks nothing first: restoring is not destructive, because the code from before is kept', () => {
    bar.open();
    click('hist-restore');
    expect(host.restore).toHaveBeenCalledTimes(1); // (no confirmation step in between)
  });
  it('is not offered in a read-only pad', () => {
    host.isReadOnly = true;
    bar.open();
    expect($('hist-restore').hidden).toBe(true);
    expect($('hist-back').hidden).toBe(false);
  });
});
