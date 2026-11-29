import { ptToPx } from './font-size';

// How tall the pad wants its frame (docs/PROTOCOL.md, "Frame height"). The pad fills its frame, so it does not measure its content: the height follows from the rows the question
// asked for and the font size, and the pad tells the page that frames it (SYNC_HEIGHT). The page's script holds the same numbers (`window.PYCOPAD_SIZING` in
// public/pycopad-mdl-quiz.js) for the height before the pad has reported; tests/frame-sizing.test.ts and tests/quiz-script.test.ts check that the two agree.

/** The least height a frame is given: a toolbar, a few lines of code and the output. It is also the least the page accepts as a report, so a report of 0 (a frame in a hidden tab measures nothing) is never obeyed, and no loader has a floor of its own. */
export const LEAST_HEIGHT = 180;
/** The height of a pad that was asked for no rows. */
export const DEFAULT_HEIGHT = 400;
/** The pad's own chrome: the toolbar and the padding around the code, with a buffer. */
export const CHROME_HEIGHT = 75;
export const LINE_HEIGHT_RATIO = 1.5;

export function desiredHeight(rows: number, fontSizePt: number): number {
  if (!(rows > 0)) return DEFAULT_HEIGHT;
  return Math.max(LEAST_HEIGHT, Math.round(CHROME_HEIGHT + rows * ptToPx(fontSizePt) * LINE_HEIGHT_RATIO));
}
