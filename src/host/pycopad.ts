// pycopad.js: the plain embed (no answer box): a frame of the pad for each `.python-ide-embed`, `<script data-create-pad>` or `<pyco-pad>`, with the starter code sent once the pad says it is up.
import { MSG } from '../protocol';
import { collectEmbeds, folderOf, hasEmbeds, makePadFrame, widgetBackground } from './shared';

(function () {
  const currentScript = document.currentScript as HTMLScriptElement | null;

  function initEmbeds() {
    if (!hasEmbeds()) return;
    const base = folderOf(currentScript || (document.currentScript as HTMLScriptElement | null));
    const embeds = collectEmbeds();

    for (const embed of embeds) {
      const height = embed.getAttribute('data-height') || 400;
      const iframe = makePadFrame(height, widgetBackground());

      // Load standard mode (no sync=true required)
      iframe.src = `${base}/`;

      embed.appendChild(iframe);

      if (embed._starterCode) {
        // Send the starter code once the iframe signals it's ready: the pad sends SYNC_HEIGHT when it mounts, so we listen for that.
        let sent = false;
        window.addEventListener('message', (e: MessageEvent) => {
          if (e.source === iframe.contentWindow && e.data && e.data.type === MSG.SYNC_HEIGHT && !sent) {
            sent = true;
            iframe.contentWindow!.postMessage({ type: MSG.LOAD_CONTENT, payload: { content: embed._starterCode } }, '*');
          }
        });
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEmbeds);
  } else {
    initEmbeds();
  }
})();
