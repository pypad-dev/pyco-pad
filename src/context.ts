// Which question a pad is in. The page that frames the pad (the quiz script) knows the name of the answer box, such as q123:1_answer, which holds the attempt and
// the question; the pad asks for it and keeps that question's saved versions under it (history.ts). Messages are {type, payload}, as the others are (docs/PROTOCOL.md).

/** Asks the page, now and a few times more (it may not be listening yet), until it answers; calls `onKey` once, with the key. Only the page that frames the pad is heard. */
import { MSG, postToPage } from './protocol';

export function requestContext(parent: Window, onKey: (key: string) => void, listener: Window = window, delays: number[] = [0, 1000, 3000, 6000]): void {
  let done = false;
  listener.addEventListener('message', (event: MessageEvent) => {
    const data = event.data;
    if (done || event.source !== parent || !data || data.type !== MSG.PYCOPAD_CONTEXT) return;
    const key = data.payload && data.payload.key;
    if (typeof key !== 'string' || !key) return;
    done = true;
    onKey(key);
  });
  for (const delay of delays) setTimeout(() => { if (!done) postToPage({ type: MSG.PYCOPAD_CONTEXT_REQUEST }, parent); }, delay);
}
