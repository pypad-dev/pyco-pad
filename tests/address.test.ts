import { describe, expect, it } from 'vitest';
import { readAddress } from '../src/address';

describe('the pad\'s address', () => {
  const opts = (search: string, hash: string) => Object.fromEntries(readAddress(search, hash).options);

  it('reads options after ?', () => {
    expect(opts('?sync=true&rows=8&editor=cm6', '')).toEqual({ sync: 'true', rows: '8', editor: 'cm6' });
  });

  it('reads options after #, which is how a page asks for one kept copy of the pad', () => {
    expect(opts('', '#sync=true&rows=8&notes=true')).toEqual({ sync: 'true', rows: '8', notes: 'true' });
  });

  it('takes the one after # where a key is in both', () => {
    expect(opts('?rows=4&sync=true', '#rows=9')).toEqual({ rows: '9', sync: 'true' });
  });

  it('reads the code as written, in either form, and does not take it for an option', () => {
    expect(readAddress('', '#c=N4Ig+A-$').code).toEqual({ form: 'c', value: 'N4Ig+A-$' }); // (a `+` stays a `+`)
    expect(readAddress('', '#b=cHJpbnQoMSk').code).toEqual({ form: 'b', value: 'cHJpbnQoMSk' });
    expect(opts('', '#c=abc')).toEqual({});
  });

  it('reads options and code together, and neither when there is no address', () => {
    const both = readAddress('?kernel=worker', '#sync=true&rows=3&c=N4Ig');
    expect(Object.fromEntries(both.options)).toEqual({ kernel: 'worker', sync: 'true', rows: '3' });
    expect(both.code).toEqual({ form: 'c', value: 'N4Ig' });
    expect(readAddress('', '')).toEqual({ options: new URLSearchParams(), code: null });
  });

  it('is not thrown by a hash it cannot read', () => {
    expect(() => readAddress('', '#%E0%A4%A&x=%zz&novalue')).not.toThrow();
  });
});
