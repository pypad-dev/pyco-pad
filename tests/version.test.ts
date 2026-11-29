// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { readVersion } from '../src/version';

describe('the version the pad shows', () => {
  afterEach(() => { delete (globalThis as any).fetch; });
  it('is the one in the release folder\'s version.json', async () => {
    (globalThis as any).fetch = () => Promise.resolve({ json: () => Promise.resolve({ version: '1.2.0-rc.2' }) });
    expect(await readVersion()).toBe('1.2.0-rc.2');
  });
  it('is "not known" when there is none, it cannot be read, or it says nothing', async () => {
    (globalThis as any).fetch = () => Promise.reject(new Error('blocked'));
    expect(await readVersion()).toBe('not known');
    (globalThis as any).fetch = () => Promise.resolve({ json: () => Promise.reject(new Error('not json')) });
    expect(await readVersion()).toBe('not known');
    (globalThis as any).fetch = () => Promise.resolve({ json: () => Promise.resolve({ version: 5 }) });
    expect(await readVersion()).toBe('not known');
  });
});
