// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requestContext } from '../src/context';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const answer = (listener: Window, source: unknown, data: unknown) => listener.dispatchEvent(new MessageEvent('message', { data, source: source as Window }));
const fakeParent = () => ({ postMessage: vi.fn() }) as unknown as Window;

describe('asking the page which question this is', () => {
  it('asks at once, and again after a pause, until it is answered', () => {
    const parent = fakeParent();
    requestContext(parent, () => {});
    vi.advanceTimersByTime(0);
    expect(parent.postMessage).toHaveBeenCalledWith({ type: 'PYCOPAD_CONTEXT_REQUEST' }, '*');
    vi.advanceTimersByTime(1000);
    expect(parent.postMessage).toHaveBeenCalledTimes(2);
  });
  it('gives the key from the page\'s answer, once, and stops asking', () => {
    const parent = fakeParent();
    const keys: string[] = [];
    requestContext(parent, (key) => keys.push(key));
    vi.advanceTimersByTime(0);
    answer(window, parent, { type: 'PYCOPAD_CONTEXT', payload: { key: 'q123:1_answer' } });
    answer(window, parent, { type: 'PYCOPAD_CONTEXT', payload: { key: 'q999:1_answer' } });
    vi.advanceTimersByTime(10_000);
    expect(keys).toEqual(['q123:1_answer']);
    expect(parent.postMessage).toHaveBeenCalledTimes(1);
  });
  it('listens only to the page that frames it, and takes only a real key', () => {
    const parent = fakeParent();
    const keys: string[] = [];
    requestContext(parent, (key) => keys.push(key));
    answer(window, window, { type: 'PYCOPAD_CONTEXT', payload: { key: 'from-somewhere-else' } }); // not the parent
    answer(window, parent, { type: 'PYCOPAD_CONTEXT', payload: {} });
    answer(window, parent, { type: 'PYCOPAD_CONTEXT', payload: { key: 5 } });
    answer(window, parent, { type: 'PYCOPAD_CONTEXT', payload: { key: '' } });
    answer(window, parent, { type: 'SOMETHING_ELSE', payload: { key: 'x' } });
    answer(window, parent, null);
    expect(keys).toEqual([]);
  });
});
