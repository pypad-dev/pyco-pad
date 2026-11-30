import { ptToPx } from './font-size';
import { SIZING } from './protocol';

// How tall the pad wants its frame (docs/PROTOCOL.md, "Frame height"). The pad fills its frame, so it does not measure its content: the height follows from the rows the question
// asked for and the font size, and the pad tells the page that frames it (SYNC_HEIGHT). The page's script holds the same numbers (`window.PYCOPAD_SIZING` in
// public/pycopad-mdl-quiz.js) for the height before the pad has reported; tests/frame-sizing.test.ts and tests/quiz-script.test.ts check that the two agree.

/** The numbers are in protocol.ts (SIZING): the page's script uses the same ones. */
export const LEAST_HEIGHT: number = SIZING.least;
export const DEFAULT_HEIGHT: number = SIZING.fallback;
export const CHROME_HEIGHT: number = SIZING.chrome;
export const LINE_HEIGHT_RATIO: number = SIZING.lineRatio;

export function desiredHeight(rows: number, fontSizePt: number): number {
  if (!(rows > 0)) return DEFAULT_HEIGHT;
  return Math.max(LEAST_HEIGHT, Math.round(CHROME_HEIGHT + rows * ptToPx(fontSizePt) * LINE_HEIGHT_RATIO));
}
