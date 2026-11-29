// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHROME_HEIGHT, DEFAULT_HEIGHT, LEAST_HEIGHT, desiredHeight } from '../src/frame-sizing';
import { setupFrameHeight } from '../src/frame-height';
import { DEFAULT_FONT_SIZE_PT } from '../src/font-size';

describe('the height the pad wants', () => {
  it('follows the rows and the font size', () => {
    expect(desiredHeight(10, 11)).toBe(Math.round(CHROME_HEIGHT + 10 * (11 * 4 / 3) * 1.5));
    expect(desiredHeight(10, 14)).toBeGreaterThan(desiredHeight(10, 11));
    expect(desiredHeight(20, 11)).toBeGreaterThan(desiredHeight(10, 11));
  });
  it('is never less than the least a frame is given, however few the rows', () => {
    expect(desiredHeight(1, 6)).toBe(LEAST_HEIGHT);
    expect(desiredHeight(3, 11)).toBeGreaterThanOrEqual(LEAST_HEIGHT);
  });
  it('is the default when no rows were asked for (never measured from the frame itself)', () => {
    expect(desiredHeight(0, 11)).toBe(DEFAULT_HEIGHT);
    expect(desiredHeight(NaN, 11)).toBe(DEFAULT_HEIGHT);
  });
  it('is a whole number', () => {
    for (let rows = 1; rows < 60; rows++) for (const pt of [6, 11, 13, 36]) expect(Number.isInteger(desiredHeight(rows, pt))).toBe(true);
  });
});

describe('telling the page', () => {
  afterEach(() => vi.restoreAllMocks());
  const post = () => vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {});

  it('sends SYNC_HEIGHT with the height wanted', () => {
    const spy = post();
    setupFrameHeight(10).notify(11);
    expect(spy).toHaveBeenCalledWith({ type: 'SYNC_HEIGHT', payload: { height: desiredHeight(10, 11) } }, '*');
  });
  it('always sends the first report (the page takes it as the sign the pad is up), even with no rows', () => {
    const spy = post();
    setupFrameHeight(0).notify(DEFAULT_FONT_SIZE_PT);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toEqual({ type: 'SYNC_HEIGHT', payload: { height: DEFAULT_HEIGHT } });
  });
  it('does not repeat itself: the same height again sends nothing, a different one does', () => {
    const spy = post();
    const frame = setupFrameHeight(10);
    frame.notify(11);
    frame.notify(11);
    expect(spy).toHaveBeenCalledTimes(1);
    frame.notify(14);
    expect(spy).toHaveBeenCalledTimes(2);
  });
  it('sends nothing more for no rows when the font size changes (nothing about the height changed)', () => {
    const spy = post();
    const frame = setupFrameHeight(0);
    frame.notify(11);
    frame.notify(20);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
