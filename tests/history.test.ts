import { beforeEach, describe, expect, it } from 'vitest';
import { EXPIRES_MS, HistoryStore, MAX_CHARS, MAX_SNAPSHOTS } from '../src/history';

// A stand-in for localStorage, with a size limit so a full disk can be tried.
class FakeStorage {
  data = new Map<string, string>();
  limit = Infinity;
  broken = false;
  get length() { return this.data.size; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  getItem(k: string) { if (this.broken) throw new Error('blocked'); return this.data.get(k) ?? null; }
  setItem(k: string, v: string) {
    if (this.broken) throw new Error('blocked');
    const others = [...this.data].filter(([name]) => name !== k).reduce((sum, [, value]) => sum + value.length, 0);
    if (others + v.length > this.limit) throw new DOMException('full', 'QuotaExceededError');
    this.data.set(k, v);
  }
  removeItem(k: string) { this.data.delete(k); }
}

let storage: FakeStorage;
let clock: number;
const store = (key = 'q1:1_answer') => new HistoryStore(storage as unknown as Storage, key, () => clock);
beforeEach(() => { storage = new FakeStorage(); clock = 1_000_000; });

describe('keeping versions', () => {
  it('keeps each different text with its time and reason, newest first', () => {
    const h = store();
    h.record('a', 'load');
    clock += 30_000;
    h.record('ab', 'timer');
    clock += 30_000;
    h.record('abc', 'run');
    expect(h.list().map((v) => [v.text, v.reason, v.at])).toEqual([['abc', 'run', 1_060_000], ['ab', 'timer', 1_030_000], ['a', 'load', 1_000_000]]);
  });
  it('does not keep the same text again, and keeps the time it was first seen', () => {
    const h = store();
    h.record('a', 'load');
    clock += 60_000;
    h.record('a', 'timer');
    h.record('a', 'timer');
    expect(h.list()).toEqual([{ at: 1_000_000, reason: 'load', text: 'a' }]);
  });
  it('makes a timer version the run that found it unchanged, but never the other way', () => {
    const h = store();
    h.record('a', 'timer');
    h.record('a', 'run');
    expect(h.list()[0].reason).toBe('run');
    h.record('a', 'timer');
    expect(h.list()[0].reason).toBe('run');
  });
  it('keeps each question\'s own versions', () => {
    store('q1:1_answer').record('one', 'load');
    store('q2:1_answer').record('two', 'load');
    expect(store('q1:1_answer').list().map((v) => v.text)).toEqual(['one']);
    expect(store('q2:1_answer').list().map((v) => v.text)).toEqual(['two']);
  });
  it('is empty for a question it has not seen, and for damaged data', () => {
    expect(store().list()).toEqual([]);
    storage.data.set('pycopad:history:q1:1_answer', '{not json');
    expect(store().list()).toEqual([]);
    storage.data.set('pycopad:history:q1:1_answer', JSON.stringify([{ at: 1, reason: 'run', text: 'ok' }, { nonsense: true }, 5]));
    expect(store().list()).toEqual([{ at: 1, reason: 'run', text: 'ok' }]);
  });
});

describe('the limits', () => {
  it('drops the oldest timer versions first when there are too many, keeping the runs, loads and the newest', () => {
    const h = store();
    h.record('start', 'load');
    h.record('ran', 'run');
    for (let i = 0; i < MAX_SNAPSHOTS + 20; i++) h.record('v' + i, 'timer');
    const kept = h.list();
    expect(kept).toHaveLength(MAX_SNAPSHOTS);
    expect(kept.some((v) => v.text === 'start')).toBe(true);
    expect(kept.some((v) => v.text === 'ran')).toBe(true);
    expect(kept[0].text).toBe('v' + (MAX_SNAPSHOTS + 19));
    expect(kept.some((v) => v.text === 'v0')).toBe(false);
  });
  it('drops the oldest of all when only meaningful versions are left', () => {
    const h = store();
    for (let i = 0; i < MAX_SNAPSHOTS + 5; i++) h.record('r' + i, 'run');
    const kept = h.list();
    expect(kept).toHaveLength(MAX_SNAPSHOTS);
    expect(kept.some((v) => v.text === 'r0')).toBe(false);
    expect(kept[0].text).toBe('r' + (MAX_SNAPSHOTS + 4));
  });
  it('keeps no more text than the limit, but always the newest version', () => {
    const h = store();
    const big = 'x'.repeat(MAX_CHARS / 4);
    for (let i = 0; i < 8; i++) h.record(big + i, 'timer');
    const total = h.list().reduce((sum, v) => sum + v.text.length, 0);
    expect(total).toBeLessThanOrEqual(MAX_CHARS);
    expect(h.list()[0].text).toBe(big + 7);
    store('other').record('x'.repeat(MAX_CHARS * 2), 'run'); // one version bigger than the limit is still kept
    expect(store('other').list()).toHaveLength(1);
  });
  it('keeps the newest half when storage is full, and says no when it still cannot', () => {
    const h = store();
    for (let i = 0; i < 6; i++) h.record('text number ' + i, 'timer');
    storage.limit = 230;
    expect(h.record('one more version of the text', 'run')).toBe(true);
    expect(h.list()[0].text).toBe('one more version of the text');
    expect(h.list().length).toBeLessThan(7);
    storage.limit = 5;
    expect(h.record('this cannot fit at all', 'run')).toBe(false);
  });
});

describe('expiry', () => {
  it('removes the versions of questions whose newest is more than a day old, and leaves the rest', () => {
    store('old').record('a', 'run');
    clock += EXPIRES_MS + 1;
    store('new').record('b', 'run');
    store('new').pruneStale();
    expect(store('old').list()).toEqual([]);
    expect(store('new').list().map((v) => v.text)).toEqual(['b']);
  });
  it('leaves what is not its own alone', () => {
    storage.setItem('py_ide_theme', 'dark');
    store().record('a', 'run');
    clock += EXPIRES_MS + 1;
    store().pruneStale();
    expect(storage.getItem('py_ide_theme')).toBe('dark');
  });
  it('removes damaged entries', () => {
    storage.data.set('pycopad:history:junk', 'not json');
    store().pruneStale();
    expect(storage.data.has('pycopad:history:junk')).toBe(false);
  });
});

describe('when the browser will not keep anything', () => {
  it('says so, and never throws', () => {
    storage.broken = true;
    const h = store();
    expect(h.available()).toBe(false);
    expect(h.record('a', 'run')).toBe(false);
    expect(h.list()).toEqual([]);
    expect(() => h.pruneStale()).not.toThrow();
  });
  it('says it can when it can', () => {
    expect(store().available()).toBe(true);
    expect(storage.data.size).toBe(0); // (the test write is cleaned up)
  });
});
