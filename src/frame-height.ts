import { desiredHeight } from './frame-sizing';
import { MSG, postToPage } from './protocol';

// Tells the page that frames the pad how tall to make its frame (SYNC_HEIGHT, docs/PROTOCOL.md): once at the start, and again when the font size changes the height wanted.
// A repeat of the last value is not sent. The page also takes the first report as the sign that the pad is up, so one is always sent.
export function setupFrameHeight(targetRows: number) {
  let last = NaN;
  return {
    notify(fontSizePt: number) {
      const height = desiredHeight(targetRows, fontSizePt);
      if (height === last) return;
      last = height;
      postToPage({ type: MSG.SYNC_HEIGHT, payload: { height } });
    },
  };
}
