import { ptToPx } from './font-size';

// Tells the page that frames the pad how tall it needs to be (SYNC_HEIGHT, docs/PROTOCOL.md): from the rows the page asked for (`rows=` in the address) at the
// current font size, or from the pad's own content when it asked for none.
export function setupFrameHeight(targetRows: number) {
  return {
    notify(fontSizePt: number) {
      // toolbar + code padding + a buffer; the panels no longer have a CODE bar
      const lineHeight = ptToPx(fontSizePt) * 1.5;
      const chromeHeight = 75;
      let neededHeight: number;
      if (targetRows > 0) {
        neededHeight = Math.round(chromeHeight + targetRows * lineHeight);
      } else {
        const containerEl = document.getElementById('main-container');
        neededHeight = Math.max(350, containerEl ? containerEl.scrollHeight + 40 : 380);
      }
      window.parent.postMessage({ type: 'SYNC_HEIGHT', payload: { height: neededHeight } }, '*');
    },
  };
}
