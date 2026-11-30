// embed.js, the first name of the quiz script: loads pycopad-mdl-quiz.js from the same folder, with the same data attributes, for pages written before the rename.
import { folderOf } from './shared';

(function () {
  console.warn('[PycoPad] You are loading embed.js, which is deprecated. It is automatically loading pycopad-mdl-quiz.js for backwards compatibility. Please update your embed codes to point to pycopad-mdl-quiz.js directly.');

  const currentScript = document.currentScript as HTMLScriptElement | null;
  const script = document.createElement('script');
  script.src = `${folderOf(currentScript)}/pycopad-mdl-quiz.js`;

  // Copy all data attributes so pycopad-mdl-quiz.js inherits them
  if (currentScript) {
    Array.from(currentScript.attributes).forEach((attr) => {
      if (attr.name.startsWith('data-')) script.setAttribute(attr.name, attr.value);
    });
  }

  document.head.appendChild(script);
})();
