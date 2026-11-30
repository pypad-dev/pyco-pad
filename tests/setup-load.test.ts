import { describe, expect, it } from 'vitest';
import { CHECKS, DEFAULT_LOAD, parseLoad } from '../src/host/setup-load';

describe('the setup page: which checks run', () => {
  const ids = (text: string) => parseLoad(text).map((a) => a.check.id);

  it('runs every check when nothing is asked for', () => {
    expect(ids('')).toEqual([]);
    expect(ids(DEFAULT_LOAD)).toEqual(CHECKS.map((c) => c.id));
  });

  it('runs the ones named, in the order of the list and once each', () => {
    expect(ids('worker files worker')).toEqual(['files', 'worker']);
    expect(ids('  skulpt   ')).toEqual(['skulpt']);
  });

  it('reports a name that is not a check, after the others, and still runs the rest', () => {
    const asked = parseLoad('bogus files');
    expect(asked.map((a) => a.check.id)).toEqual(['files', 'bogus']);
    expect(asked[0].error).toBeNull();
    expect(asked[1].error).toBe('unknown check');
  });

  it('knows which checks start Python, and how (the pad frame address)', () => {
    expect(CHECKS.find((c) => c.id === 'files')!.engine).toBeUndefined();
    expect(CHECKS.find((c) => c.id === 'skulpt')!.engine).toBe('');
    expect(CHECKS.find((c) => c.id === 'worker')!.engine).toBe('kernel=worker');
  });
});
