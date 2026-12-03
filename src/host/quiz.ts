import { MSG, type OutputPayload } from '../protocol';
import { collectEmbeds, folderOf, hasEmbeds, makePadFrame, makeResizeHandle, padAddress, padFrameOf, sizing, strings, widgetBackground } from './shared';

// pycopad-mdl-quiz.js: the one script a question page loads. It finds the question's embed and puts the pad in a frame (or over the answer box, with a toggle), connects the frame to
// Moodle's answer box (the lms-widget-manager), sizes the frame, tells the pad which question it is in and what its theme's edge is, and loads the Use buttons and code images.
// It is built into one classic script (scripts/build-host-scripts.mjs): a page loads it with <script src>.
(function () {
  // The frame's height. The pad fills its frame and reports the height it wants (SYNC_HEIGHT) from the rows and the font size; these are the pad's own numbers (src/protocol.ts
  // SIZING, src/frame-sizing.ts), for the height before it reports. `least` is the one floor: a report below it, or one that is not a finite number, is not obeyed, and a frame is
  // never made smaller than it. The toggle plugin and the manual resize use it too.
  window.PYCOPAD_SIZING = sizing;

  const currentScript = document.currentScript as HTMLScriptElement | null;
  const defaultBase = folderOf(currentScript);

  // --- CONFIGURATION ---
  // The user-facing strings, shared across all widgets and plugins. A page may define window.PYTHON_IDE_STRINGS first with just the strings it changes: the rest keep these.
  window.PYTHON_IDE_STRINGS = Object.assign({
    useCodeBtn: 'Use',
    switchToTextEditorBtn: 'Switch to Text Editor',
    switchToIdeBtn: 'Switch to Code Pad',
    dragToResizeTitle: 'Drag to resize editor',
    iframeTitle: 'Python code editor',
    // The start-page check (data-start-check) and the setup box (data-preload)
    checkImageTitle: 'Python code pad: hello world',
    checkChecking: 'Checking that the code boxes load…',
    checkReady: 'The Python code pad has loaded and run. Both boxes below are working.',
    checkNotWorking: 'Not working: {parts} did not load. Tell an invigilator before you start.',
    checkImagePart: 'the example code box',
    checkPadPart: 'the code pad',
    checkJoin: ' and ',
    setupTitle: 'PythonCodepad setup check',
    setupChecking: 'Checking this page’s scripts…',
    setupReady: 'This page’s scripts are ready.',
    setupFailed: 'This page could not load: {files}. Tell your teacher.',
    checkPagePart: 'the page scripts ({files})',
    checkVersion: 'Version {version}, loaded from {address}',
    checkVersionUnknown: 'Version not known, loaded from {address}',
  }, window.PYTHON_IDE_STRINGS);

  // Centralized LMS Widget Manager CDN configuration
  const DEFAULT_LMS_WIDGET_MANAGER_URL = `${defaultBase}/lms-widget-manager.iife.js`;
  const lmsWidgetManagerUrl = window.LMS_WIDGET_MANAGER_URL ||
    (currentScript && (currentScript.getAttribute('data-widget-manager-url') || currentScript.getAttribute('data-manager-url'))) ||
    DEFAULT_LMS_WIDGET_MANAGER_URL;
  window.LMS_WIDGET_MANAGER_URL = lmsWidgetManagerUrl;

  function loadLMSWidgetManager(): Promise<unknown> {
    if (window.LMSWidgetManager) {
      return Promise.resolve(window.LMSWidgetManager);
    }

    return new Promise((resolve, reject) => {
      // Check if script tag is already in the document
      const existing = document.querySelector('script[data-lms-manager]');
      if (existing) {
        existing.addEventListener('load', () => resolve(window.LMSWidgetManager));
        existing.addEventListener('error', reject);
        return;
      }

      const script = document.createElement('script');
      script.setAttribute('data-lms-manager', 'true');
      script.src = window.LMS_WIDGET_MANAGER_URL || DEFAULT_LMS_WIDGET_MANAGER_URL;
      script.onload = () => resolve(window.LMSWidgetManager);
      script.onerror = (err) => reject(new Error('Failed to load LMSWidgetManager: ' + err));
      document.head.appendChild(script);
    });
  }
  window.loadLMSWidgetManager = loadLMSWidgetManager;

  // The Use button on each code block of a question (moodle-pre-decorator.js, from the same folder as this script, so the same version).
  // A question switches it off with data-use-buttons="false" on this script.
  function loadCodeButtons() {
    if (window.__pycopadButtonsLoading) return;
    window.__pycopadButtonsLoading = true;
    const script = document.createElement('script');
    script.src = `${defaultBase}/moodle-pre-decorator.js`;
    document.head.appendChild(script);
  }

  // Code images (<div data-code-image="...">, made by the helper at /code-image): code-images.js, from the same folder, draws each as a picture.
  // It is loaded only by a page that has one, and draws any that come later when asked again.
  function renderCodeImages() {
    if (!document.querySelector('[data-code-image]:not([data-rendered])')) return;
    if (window.PycoPadCodeImages) { window.PycoPadCodeImages.render(); return; }
    if (window.__pycopadImagesLoading) return;
    window.__pycopadImagesLoading = true;
    const script = document.createElement('script');
    script.src = `${defaultBase}/code-images.js`;
    document.head.appendChild(script);
  }

  // data-preload on this script puts the setup check where the script is: the page that shows the check (docs/SETUP-CHECK.md).
  // A browser keeps files per page and per frame, so the check does it twice: a frame of the site (setup.html) loads the files the pad
  // uses, and this page loads the scripts it uses itself. Both must work for the rest of the quiz to come from the cache.
  const PAGE_FILES = ['pycopad-mdl-quiz.js', 'lms-widget-manager.iife.js', 'lms-toggle-plugin.js', 'moodle-pre-decorator.js', 'code-images.js'];
  /** Loads each of the page's scripts (so the browser keeps them); gives the names of those that did not load. */
  function loadPageFiles(): Promise<string[]> {
    return Promise.all(PAGE_FILES.map((name) => fetch(`${defaultBase}/${name}`)
      .then((r) => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); })
      .then(() => null, () => name)))
      .then((failed) => failed.filter((name): name is string => !!name));
  }
  /** The release this folder is (its version.json), or null. */
  function readVersion(): Promise<string | null> {
    return fetch(`${defaultBase}/version.json`).then((r) => r.json()).then((v) => (v && typeof v.version === 'string' ? v.version : null), () => null);
  }

  function showSetupCheck(tag: HTMLElement) {
    const box = document.createElement('div');
    const frame = document.createElement('iframe');
    frame.setAttribute('title', strings().setupTitle);
    // data-preload="files worker" chooses which checks run (docs/SETUP-CHECK.md); with no value, all of them
    const load = (tag.getAttribute('data-preload') || '').trim();
    frame.src = `${defaultBase}/setup${load ? `?${new URLSearchParams({ load })}` : ''}`;
    frame.style.cssText = 'width:100%;height:240px;border:1px solid #888;border-radius:6px';
    const line = document.createElement('p');
    line.setAttribute('role', 'status');
    line.textContent = strings().setupChecking;
    box.append(frame, line);
    tag.parentNode!.insertBefore(box, tag);
    // The setup page tells this page how tall it is (its details open and close); it is not held to the pad's floor, which is for a code box
    window.addEventListener('message', (e: MessageEvent) => {
      if (e.source !== frame.contentWindow || !e.data || e.data.type !== MSG.SYNC_HEIGHT) return;
      const height = e.data.payload && e.data.payload.height;
      if (typeof height === 'number' && isFinite(height) && height >= 40) frame.style.height = `${height}px`;
    });
    loadPageFiles().then((failed) => {
      line.textContent = failed.length ? strings().setupFailed.replace('{files}', failed.join(', ')) : strings().setupReady;
    });
  }

  // data-start-check on this script puts the start-page check where the script is (docs/START-CHECK.md): a "hello world" code image and a pad that runs it.
  // The page's own text is the fallback: a student whose browser cannot load this script sees only that text, which tells them to find an invigilator.
  // When the script runs it hides each [data-pycopad-fallback] element and says what it found: the code image drawn, and the pad's output (PYCOPAD_OUTPUT) read back.
  const CHECK_IMAGE = 'cHJpbnQoImhlbGxvIHdvcmxkIik'; // print("hello world"), as a code image's payload (the pad's #b= form is the same)
  const CHECK_WAIT_MS = 20000;
  function showStartCheck(tag: HTMLElement) {
    document.querySelectorAll<HTMLElement>('[data-pycopad-fallback]').forEach((el) => { el.hidden = true; });
    const box = document.createElement('div');
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    const image = document.createElement('div');
    image.setAttribute('data-code-image', CHECK_IMAGE);
    const frame = document.createElement('iframe');
    frame.setAttribute('title', strings().checkImageTitle);
    frame.src = `${defaultBase}/?autorun=true&shareOutput=true#b=${CHECK_IMAGE}`;
    frame.style.cssText = 'width:100%;height:280px;border:0;border-radius:8px;margin-top:8px';
    const detail = document.createElement('p');
    detail.style.cssText = 'font-size:.85em;color:#444;margin:4px 0 8px';
    box.append(status, detail, image, frame);
    tag.parentNode!.insertBefore(box, tag);
    renderCodeImages();

    // For finding a fault later: which release this address came to, and where from
    readVersion().then((version) => {
      const t = strings();
      detail.textContent = (version ? t.checkVersion.replace('{version}', version) : t.checkVersionUnknown).replace('{address}', defaultBase);
    });

    // The scripts the questions' pages use are loaded now too, so the browser keeps them for the attempt
    const state: { padOutput: OutputPayload | null; pageFailed: string[] | null } = { padOutput: null, pageFailed: null };
    loadPageFiles().then((failed) => { state.pageFailed = failed; settle(); });
    const show = (kind: 'checking' | 'ready' | 'problem', text: string) => {
      status.textContent = text;
      status.style.cssText = 'font-weight:600;padding:8px 12px;border-radius:6px;border-left:6px solid ' + (kind === 'ready' ? '#1a7f37' : kind === 'problem' ? '#c00' : '#888') + ';background:' + (kind === 'ready' ? '#e6f4ea' : kind === 'problem' ? '#fde8e8' : '#f2f2f2') + ';color:#000';
    };
    const imageDrawn = () => !!image.querySelector('canvas');
    const padWorked = () => state.padOutput !== null && state.padOutput.error === null && state.padOutput.text === 'hello world';
    const pageWorked = () => state.pageFailed !== null && state.pageFailed.length === 0;
    const settle = () => {
      if (imageDrawn() && padWorked() && pageWorked()) show('ready', strings().checkReady);
    };
    show('checking', strings().checkChecking);
    window.addEventListener('message', (e: MessageEvent) => {
      if (e.source !== frame.contentWindow || !e.data || e.data.type !== MSG.PYCOPAD_OUTPUT) return;
      state.padOutput = e.data.payload || { text: '', error: 'No result' };
      settle();
    });
    const poll = setInterval(settle, 500);
    setTimeout(() => {
      clearInterval(poll);
      if (imageDrawn() && padWorked() && pageWorked()) return;
      const t = strings();
      const pagePart = pageWorked() ? '' : t.checkPagePart.replace('{files}', state.pageFailed ? state.pageFailed.join(', ') : '…');
      const missing = [imageDrawn() ? '' : t.checkImagePart, padWorked() ? '' : t.checkPadPart, pagePart].filter(Boolean).join(t.checkJoin);
      show('problem', t.checkNotWorking.replace('{parts}', missing));
    }, CHECK_WAIT_MS);
  }

  // --- STRATEGIES ---

  // Strategy 1: Default Swap (Immediate replacement, no toggle)
  function applyDefaultSwap(embed: HTMLElement, textarea: HTMLTextAreaElement | null, height: string | number | null, rows: number, base: string, widgetBg: string, starterCode?: string) {
    if (textarea && starterCode && !textarea.value) {
      textarea.value = starterCode;
    }
    if (textarea) {
      textarea.style.position = 'absolute';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      textarea.tabIndex = -1;
      const answerBlock = textarea.closest<HTMLElement>('.answer');
      if (answerBlock) {
        answerBlock.style.display = 'none';
      }
    }

    const container = document.createElement('div');
    container.className = 'lms-widget-container';
    container.setAttribute('data-widget-origin', '*');
    container.setAttribute('data-origin', '*');
    if (textarea) {
      if (textarea.id) container.setAttribute('data-lms-target-textarea', '#' + textarea.id);
      if (textarea.name) container.setAttribute('data-lms-textarea-name', textarea.name);
    }
    container.style.position = 'relative';
    container.style.width = '100%';
    container.style.height = (height || 400) + 'px';
    container.style.borderRadius = '8px';
    embed.appendChild(container);

    const iframe = makePadFrame(height || 400, widgetBg);
    iframe.setAttribute('data-lms-widget', 'true');
    iframe.src = padAddress(base, embed, rows);

    container.appendChild(iframe);

    // Resize Handle (Lower RHS, textarea style)
    const resizeHandle = makeResizeHandle(
      'position: absolute; right: 2px; bottom: 2px; width: 16px; height: 16px; cursor: se-resize; z-index: 25; opacity: 0.5; transition: opacity 0.2s; user-select: none; touch-action: none;',
      widgetBg,
      strings().dragToResizeTitle,
    );
    container.appendChild(resizeHandle);

    let isDragging = false;
    let startY = 0;
    let startHeight = 0;

    resizeHandle.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      isDragging = true;
      iframe.__isManuallyResized = true;
      startY = e.clientY;
      startHeight = container.offsetHeight;
      try {
        resizeHandle.setPointerCapture(e.pointerId);
      } catch { /* not every browser can */ }

      iframe.style.pointerEvents = 'none';
      document.body.style.userSelect = 'none';

      const onPointerMove = (moveEvt: PointerEvent) => {
        if (!isDragging) return;
        const deltaY = moveEvt.clientY - startY;
        const newHeight = Math.max(sizing.least, Math.round(startHeight + deltaY));
        container.style.height = newHeight + 'px';
        iframe.style.height = newHeight + 'px';
        iframe.setAttribute('height', String(newHeight));
      };

      const onPointerUp = () => {
        if (!isDragging) return;
        isDragging = false;
        try {
          resizeHandle.releasePointerCapture(e.pointerId);
        } catch { /* not every browser can */ }
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);

        iframe.style.pointerEvents = 'auto';
        document.body.style.removeProperty('user-select');
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
    });

    // Notify LMSWidgetManager that a new container is mounted (decoupled handshake)
    container.dispatchEvent(new CustomEvent('lms-widget:mount', {
      bubbles: true,
      detail: { container: container },
    }));

    // Ensure the external LMSWidgetManager module is loaded
    loadLMSWidgetManager();
  }

  // --- MAIN INIT ---

  function initEmbeds() {
    renderCodeImages();
    if (currentScript && currentScript.hasAttribute('data-start-check') && !currentScript.hasAttribute('data-start-check-shown')) {
      currentScript.setAttribute('data-start-check-shown', 'true');
      showStartCheck(currentScript);
    }
    if (currentScript && currentScript.hasAttribute('data-preload') && !currentScript.hasAttribute('data-setup-shown')) {
      currentScript.setAttribute('data-setup-shown', 'true');
      showSetupCheck(currentScript);
    }
    // Find traditional div embeds AND single-script embeds AND pyco-pad elements
    if (!hasEmbeds()) return;

    const base = folderOf(currentScript || (document.currentScript as HTMLScriptElement | null));
    const embeds = collectEmbeds();

    console.log('[Embed] Starting embed process...');

    for (const embed of embeds) {

      const questionBlock: ParentNode = embed.closest('.que, .moodle-question, .formulation, form') || embed.parentElement || document;
      const textarea = questionBlock.querySelector<HTMLTextAreaElement>('textarea');
      let height: string | number | null = embed.getAttribute('data-height');
      let rows = 0;

      if (textarea) {
        const attrRows = parseInt(textarea.getAttribute('rows') || '0', 10);
        if (attrRows > 0) {
          rows = attrRows;
        } else if (textarea.clientHeight > 50) {
          rows = Math.max(3, Math.round(textarea.clientHeight / 24));
        }

        if (!height) height = sizing.initialHeight(rows);
      }

      const widgetBg = widgetBackground();

      // Config reading
      let strategy = currentScript ? currentScript.getAttribute('data-strategy') : 'toggle';
      if (!strategy) strategy = 'toggle';

      let autoload = false;
      if (currentScript && currentScript.getAttribute('data-autoload') === 'true') {
        autoload = true;
      }

      if (strategy === 'toggle') {
        if (!window.LmsTogglePlugin) {
          // If we haven't started loading the plugin yet, start now.
          if (!window._lmsTogglePluginLoading) {
            window._lmsTogglePluginLoading = [];
            const pluginScript = document.createElement('script');

            // The plugin is in the same folder as this script
            let pluginUrl = `${base}/lms-toggle-plugin.js`;
            if (currentScript && currentScript.src) {
              try {
                const urlObj = new URL(currentScript.src);
                const pathParts = urlObj.pathname.split('/');
                pathParts[pathParts.length - 1] = 'lms-toggle-plugin.js';
                urlObj.pathname = pathParts.join('/');
                pluginUrl = urlObj.href;
              } catch { /* keep the folder's address */ }
            }

            pluginScript.src = pluginUrl;
            document.head.appendChild(pluginScript);

            pluginScript.onload = () => {
              if (window._lmsTogglePluginLoading) {
                window._lmsTogglePluginLoading.forEach((cb) => cb());
                window._lmsTogglePluginLoading = null;
              }
            };
            pluginScript.onerror = () => {
              console.error('[Embed] Failed to load toggle plugin from', pluginUrl);
              if (window._lmsTogglePluginLoading) {
                window._lmsTogglePluginLoading.forEach((cb) => cb(true));
                window._lmsTogglePluginLoading = null;
              }
            };
          }

          // Queue this embed to initialize once the plugin loads
          window._lmsTogglePluginLoading!.push((failed) => {
            if (!failed && window.LmsTogglePlugin) {
              window.LmsTogglePlugin.applyToggleOverlay(embed, textarea, height, rows, base, widgetBg, autoload, embed._starterCode);
            } else {
              applyDefaultSwap(embed, textarea, height, rows, base, widgetBg, embed._starterCode);
            }
          });
        } else {
          window.LmsTogglePlugin.applyToggleOverlay(embed, textarea, height, rows, base, widgetBg, autoload, embed._starterCode);
        }
      } else {
        applyDefaultSwap(embed, textarea, height, rows, base, widgetBg, embed._starterCode);
      }
    }

    if (!window.__pythonIdeHeightListenerAttached) {
      window.__pythonIdeHeightListenerAttached = true;
      window.addEventListener('message', (e: MessageEvent) => {
        // A pad asks which question it is in (so it can keep that question's saved versions apart): the name of its answer box, such as q123:1_answer,
        // which holds the attempt and the question. Answered only to the frame that asked, and only for a frame this script made.
        if (e.data && e.data.type === MSG.PYCOPAD_CONTEXT_REQUEST) {
          const frame = padFrameOf(e.source);
          const container = frame && frame.closest('.lms-widget-container');
          const key = container && container.getAttribute('data-lms-textarea-name');
          if (key) (e.source as Window).postMessage({ type: MSG.PYCOPAD_CONTEXT, payload: { key } }, '*');
          return;
        }
        // A pad says which background its theme has, so the frame behind its rounded corners is the same (only for a frame this script made).
        if (e.data && e.data.type === MSG.PYCOPAD_THEME) {
          const frame = padFrameOf(e.source);
          const background = e.data.payload && e.data.payload.background;
          if (frame && typeof background === 'string' && /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%/]+\))$/i.test(background)) frame.style.background = background;
          return;
        }
        if (e.data && e.data.type === MSG.SYNC_HEIGHT) {
          const newHeight = e.data.payload?.height ?? e.data.height;
          if (sizing.accepts(newHeight)) {
            const frame = padFrameOf(e.source);
            if (!frame || frame.__isManuallyResized) return;

            frame.setAttribute('height', String(newHeight));
            if (typeof frame.__updateToggleHeight === 'function') {
              frame.__updateToggleHeight(newHeight);
            } else {
              const container = frame.closest<HTMLElement>('.lms-widget-container');
              if (container) {
                container.style.height = newHeight + 'px';
              } else {
                frame.style.height = newHeight + 'px';
              }
            }
          }
        }
      });
    }

    // Notify that initial embeds are processed
    document.dispatchEvent(new CustomEvent('lms-widgets:init', {
      bubbles: true,
    }));

    // Ensure the external LMSWidgetManager module is loaded
    loadLMSWidgetManager();
    loadCodeButtons();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEmbeds);
  } else {
    initEmbeds();
  }
})();
