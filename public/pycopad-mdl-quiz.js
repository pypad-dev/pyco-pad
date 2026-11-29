(function () {
  // The frame's height. The pad fills its frame and reports the height it wants (SYNC_HEIGHT) from the rows and the font size; these are the same numbers as the pad's
  // (src/frame-sizing.ts; tests/quiz-script.test.ts checks they agree), for the height before it reports. `least` is the one floor: a report below it, or one that is not a
  // finite number, is not obeyed, and a frame is never made smaller than it. The toggle plugin and the manual resize use it too.
  window.PYCOPAD_SIZING = {
    least: 180,
    fallback: 400,
    initialHeight: function (rows) {
      return rows > 0 ? Math.max(180, Math.round(75 + rows * (11 * 4 / 3) * 1.5)) : 400;
    },
    accepts: function (height) {
      return typeof height === 'number' && isFinite(height) && height >= 180;
    }
  };
  const SIZING = window.PYCOPAD_SIZING;

  const currentScript = document.currentScript;
  let defaultBase = 'https://pythoncodepad.com';
  if (currentScript && currentScript.src) {
    try {
      defaultBase = new URL('.', currentScript.src).href.replace(/\/$/, '');
    } catch (e) { }
  }

  // --- CONFIGURATION ---
  // You can easily edit these user-facing strings here. They will be shared across all widgets and plugins.
  // A page may define window.PYTHON_IDE_STRINGS first with just the strings it changes: the rest keep these.
  window.PYTHON_IDE_STRINGS = Object.assign({
    useCodeBtn: 'Use',
    switchToTextEditorBtn: 'Switch to Text Editor',
    switchToIdeBtn: 'Switch to Code Pad',
    dragToResizeTitle: 'Drag to resize editor',
    iframeTitle: 'Python code editor',
    // The start-page check (data-start-check) and the setup box (data-preload)
    checkImageTitle: 'Python code pad: hello world',
    checkChecking: 'Checking that the code boxes load\u2026',
    checkReady: 'The Python code pad has loaded and run. Both boxes below are working.',
    checkNotWorking: 'Not working: {parts} did not load. Tell an invigilator before you start.',
    checkImagePart: 'the example code box',
    checkPadPart: 'the code pad',
    checkJoin: ' and ',
    setupTitle: 'PycoPad setup check',
    setupChecking: 'Checking this page\u2019s scripts\u2026',
    setupReady: 'This page\u2019s scripts are ready.',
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

  function loadLMSWidgetManager() {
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
  function loadPageFiles() {
    return Promise.all(PAGE_FILES.map((name) => fetch(`${defaultBase}/${name}`)
      .then((r) => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); })
      .then(() => null, () => name)))
      .then((failed) => failed.filter(Boolean));
  }
  /** The release this folder is (its version.json), or null. */
  function readVersion() {
    return fetch(`${defaultBase}/version.json`).then((r) => r.json()).then((v) => (v && typeof v.version === 'string' ? v.version : null), () => null);
  }

  function showSetupCheck(tag) {
    const box = document.createElement('div');
    const frame = document.createElement('iframe');
    frame.setAttribute('title', window.PYTHON_IDE_STRINGS.setupTitle);
    frame.src = `${defaultBase}/setup`;
    frame.style.cssText = 'width:100%;height:170px;border:1px solid #888;border-radius:6px';
    const line = document.createElement('p');
    line.setAttribute('role', 'status');
    line.textContent = window.PYTHON_IDE_STRINGS.setupChecking;
    box.append(frame, line);
    tag.parentNode.insertBefore(box, tag);
    loadPageFiles().then((failed) => {
      line.textContent = failed.length ? window.PYTHON_IDE_STRINGS.setupFailed.replace('{files}', failed.join(', ')) : window.PYTHON_IDE_STRINGS.setupReady;
    });
  }

  // data-start-check on this script puts the start-page check where the script is (docs/START-CHECK.md): a "hello world" code image and a pad that runs it.
  // The page's own text is the fallback: a student whose browser cannot load this script sees only that text, which tells them to find an invigilator.
  // When the script runs it hides each [data-pycopad-fallback] element and says what it found: the code image drawn, and the pad's output (PYCOPAD_OUTPUT) read back.
  const CHECK_IMAGE = 'cHJpbnQoImhlbGxvIHdvcmxkIik'; // print("hello world"), as a code image's payload (the pad's #b= form is the same)
  const CHECK_WAIT_MS = 20000;
  function showStartCheck(tag) {
    document.querySelectorAll('[data-pycopad-fallback]').forEach((el) => { el.hidden = true; });
    const box = document.createElement('div');
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    const image = document.createElement('div');
    image.setAttribute('data-code-image', CHECK_IMAGE);
    const frame = document.createElement('iframe');
    frame.setAttribute('title', window.PYTHON_IDE_STRINGS.checkImageTitle);
    frame.src = `${defaultBase}/?autorun=true&shareOutput=true#b=${CHECK_IMAGE}`;
    frame.style.cssText = 'width:100%;height:280px;border:0;border-radius:8px;margin-top:8px';
    const detail = document.createElement('p');
    detail.style.cssText = 'font-size:.85em;color:#444;margin:4px 0 8px';
    box.append(status, detail, image, frame);
    tag.parentNode.insertBefore(box, tag);
    renderCodeImages();

    // For finding a fault later: which release this address came to, and where from
    readVersion().then((version) => {
      const t = window.PYTHON_IDE_STRINGS;
      detail.textContent = (version ? t.checkVersion.replace('{version}', version) : t.checkVersionUnknown).replace('{address}', defaultBase);
    });

    // The scripts the questions' pages use are loaded now too, so the browser keeps them for the attempt
    const state = { padOutput: null, pageFailed: null };
    loadPageFiles().then((failed) => { state.pageFailed = failed; settle(); });
    const show = (kind, text) => {
      status.textContent = text;
      status.style.cssText = 'font-weight:600;padding:8px 12px;border-radius:6px;border-left:6px solid ' + (kind === 'ready' ? '#1a7f37' : kind === 'problem' ? '#c00' : '#888') + ';background:' + (kind === 'ready' ? '#e6f4ea' : kind === 'problem' ? '#fde8e8' : '#f2f2f2') + ';color:#000';
    };
    const imageDrawn = () => !!image.querySelector('canvas');
    const padWorked = () => state.padOutput !== null && state.padOutput.error === null && state.padOutput.text === 'hello world';
    const pageWorked = () => state.pageFailed !== null && state.pageFailed.length === 0;
    const settle = () => {
      if (imageDrawn() && padWorked() && pageWorked()) show('ready', window.PYTHON_IDE_STRINGS.checkReady);
    };
    show('checking', window.PYTHON_IDE_STRINGS.checkChecking);
    window.addEventListener('message', (e) => {
      if (e.source !== frame.contentWindow || !e.data || e.data.type !== 'PYCOPAD_OUTPUT') return;
      state.padOutput = e.data.payload || { text: '', error: 'No result' };
      settle();
    });
    const poll = setInterval(settle, 500);
    setTimeout(() => {
      clearInterval(poll);
      if (imageDrawn() && padWorked() && pageWorked()) return;
      const t = window.PYTHON_IDE_STRINGS;
      const pagePart = pageWorked() ? '' : t.checkPagePart.replace('{files}', state.pageFailed ? state.pageFailed.join(', ') : '\u2026');
      const missing = [imageDrawn() ? '' : t.checkImagePart, padWorked() ? '' : t.checkPadPart, pagePart].filter(Boolean).join(t.checkJoin);
      show('problem', t.checkNotWorking.replace('{parts}', missing));
    }, CHECK_WAIT_MS);
  }

  // --- STRATEGIES ---

  // Strategy 1: Default Swap (Immediate replacement, no toggle)
  function applyDefaultSwap(embed, textarea, height, rows, base, widgetBg, starterCode) {
    if (textarea && starterCode && !textarea.value) {
      textarea.value = starterCode;
    }
    if (textarea) {
      textarea.style.position = 'absolute';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      textarea.tabIndex = -1;
      const answerBlock = textarea.closest('.answer');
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

    const iframe = document.createElement('iframe');
    iframe.setAttribute('data-lms-widget', 'true');
    iframe.setAttribute('title', window.PYTHON_IDE_STRINGS.iframeTitle || 'Python code editor');
    iframe.setAttribute('width', '100%');
    iframe.setAttribute('height', height || 400);
    iframe.style.width = '100%';
    iframe.style.border = 'none';
    iframe.style.outline = 'none';
    iframe.style.borderRadius = '8px';
    iframe.style.overflow = 'hidden';
    iframe.style.background = widgetBg;

    const rowsParam = rows > 0 ? `&rows=${rows}` : '';
    // Question options: data-notes and data-save-output on the embed switch on the notes view and the saved output.
    const optionParams = [['notes', 'data-notes'], ['saveOutput', 'data-save-output']]
      .filter(([, attr]) => embed.getAttribute(attr) === 'true').map(([key]) => `&${key}=true`).join('');
    // data-editor="cm6" asks for the CodeMirror 6 editor (docs/EDITOR.md); without it the pad uses the textarea editor.
    const editorParam = embed.getAttribute('data-editor') === 'cm6' ? '&editor=cm6' : '';
    // data-kernel="worker" asks for Python in a worker (docs/KERNEL.md): the Run button becomes Stop while the code runs.
    const kernelParam = embed.getAttribute('data-kernel') === 'worker' ? '&kernel=worker' : '';
    iframe.src = `${base}/?sync=true${rowsParam}${optionParams}${editorParam}${kernelParam}`;

    container.appendChild(iframe);

    // Resize Handle (Lower RHS, textarea style)
    const resizeHandle = document.createElement('div');
    resizeHandle.className = 'lms-widget-resize-handle';
    resizeHandle.title = window.PYTHON_IDE_STRINGS.dragToResizeTitle;
    resizeHandle.style.cssText = 'position: absolute; right: 2px; bottom: 2px; width: 16px; height: 16px; cursor: se-resize; z-index: 25; opacity: 0.5; transition: opacity 0.2s; user-select: none; touch-action: none;';
    resizeHandle.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block; pointer-events: none;">
        <path d="M12 4L4 12M12 8L8 12M12 12L12 12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
      </svg>
    `;
    resizeHandle.style.color = widgetBg === '#ffffff' ? '#666' : '#bbb';
    resizeHandle.addEventListener('mouseenter', () => { resizeHandle.style.opacity = '1'; });
    resizeHandle.addEventListener('mouseleave', () => { resizeHandle.style.opacity = '0.5'; });
    container.appendChild(resizeHandle);

    let isDragging = false;
    let startY = 0;
    let startHeight = 0;

    resizeHandle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      isDragging = true;
      iframe.__isManuallyResized = true;
      startY = e.clientY;
      startHeight = container.offsetHeight;
      try {
        resizeHandle.setPointerCapture(e.pointerId);
      } catch (err) { }

      iframe.style.pointerEvents = 'none';
      document.body.style.userSelect = 'none';

      const onPointerMove = (moveEvt) => {
        if (!isDragging) return;
        const deltaY = moveEvt.clientY - startY;
        const newHeight = Math.max(180, Math.round(startHeight + deltaY));
        container.style.height = newHeight + 'px';
        iframe.style.height = newHeight + 'px';
        iframe.setAttribute('height', newHeight);
      };

      const onPointerUp = () => {
        if (!isDragging) return;
        isDragging = false;
        try {
          resizeHandle.releasePointerCapture(e.pointerId);
        } catch (err) { }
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
      detail: { container: container }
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
    const embedTargets = document.querySelectorAll('.python-ide-embed:not([data-initialized]), script[data-create-pad]:not([data-initialized]), pyco-pad:not([data-initialized])');
    if (embedTargets.length === 0) return;

    let base = defaultBase;
    const scriptRef = currentScript || document.currentScript;
    if (scriptRef && scriptRef.src) {
      try {
        base = new URL('.', scriptRef.src).href.replace(/\/$/, '');
      } catch (e) { }
    }

    const embeds = [];

    embedTargets.forEach(target => {
      target.setAttribute('data-initialized', 'true');

      let embed = target;
      let starterCode = '';

      if (target.tagName.toLowerCase() === 'pyco-pad') {
        starterCode = target.textContent.trim();
        embed = document.createElement('div');
        embed.className = 'python-ide-embed';
        embed.setAttribute('data-initialized', 'true');

        Array.from(target.attributes).forEach(attr => {
          if (attr.name !== 'data-initialized') embed.setAttribute(attr.name, attr.value);
        });
        target.parentNode.insertBefore(embed, target);
        target.remove();
      } else if (target.tagName.toLowerCase() === 'script') {
        embed = document.createElement('div');
        embed.className = 'python-ide-embed';
        embed.setAttribute('data-initialized', 'true');

        Array.from(target.attributes).forEach(attr => {
          if (attr.name.startsWith('data-') && attr.name !== 'data-initialized' && attr.name !== 'data-create-pad') {
            embed.setAttribute(attr.name, attr.value);
          }
        });
        target.parentNode.insertBefore(embed, target);
      }

      embed._starterCode = starterCode;
      embeds.push(embed);
    });

    console.log('[Embed] Starting embed process...');

    for (const embed of embeds) {

      const questionBlock = embed.closest('.que, .moodle-question, .formulation, form') || embed.parentElement || document;
      const textarea = questionBlock.querySelector('textarea');
      let height = embed.getAttribute('data-height');
      let rows = 0;

      if (textarea) {
        const attrRows = parseInt(textarea.getAttribute('rows') || '0', 10);
        if (attrRows > 0) {
          rows = attrRows;
        } else if (textarea.clientHeight > 50) {
          rows = Math.max(3, Math.round(textarea.clientHeight / 24));
        }

        if (!height) height = SIZING.initialHeight(rows);
      }

      let savedTheme = 'dark';
      try {
        savedTheme = localStorage.getItem('py_ide_theme') || 'dark';
      } catch (e) { }
      const widgetBg = savedTheme === 'light' ? '#ffffff' : '#1e1e1e';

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

            // Resolve relative to embed.js path
            let pluginUrl = `${base}/lms-toggle-plugin.js`;
            if (currentScript && currentScript.src) {
              try {
                const urlObj = new URL(currentScript.src);
                const pathParts = urlObj.pathname.split('/');
                pathParts[pathParts.length - 1] = 'lms-toggle-plugin.js';
                urlObj.pathname = pathParts.join('/');
                pluginUrl = urlObj.href;
              } catch (e) { }
            }

            pluginScript.src = pluginUrl;
            document.head.appendChild(pluginScript);

            pluginScript.onload = () => {
              if (window._lmsTogglePluginLoading) {
                window._lmsTogglePluginLoading.forEach(cb => cb());
                window._lmsTogglePluginLoading = null;
              }
            };
            pluginScript.onerror = () => {
              console.error("[Embed] Failed to load toggle plugin from", pluginUrl);
              if (window._lmsTogglePluginLoading) {
                window._lmsTogglePluginLoading.forEach(cb => cb(true));
                window._lmsTogglePluginLoading = null;
              }
            };
          }

          // Queue this embed to initialize once the plugin loads
          window._lmsTogglePluginLoading.push((failed) => {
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
      window.addEventListener('message', (e) => {
        // A pad asks which question it is in (so it can keep that question's saved versions apart): the name of its answer box, such as q123:1_answer,
        // which holds the attempt and the question. Answered only to the frame that asked, and only for a frame this script made.
        if (e.data && e.data.type === 'PYCOPAD_CONTEXT_REQUEST') {
          const frame = Array.from(document.querySelectorAll('iframe[data-lms-widget]')).find((f) => f.contentWindow === e.source);
          const container = frame && frame.closest('.lms-widget-container');
          const key = container && container.getAttribute('data-lms-textarea-name');
          if (key) e.source.postMessage({ type: 'PYCOPAD_CONTEXT', payload: { key } }, '*');
          return;
        }
        // A pad says which background its theme has, so the frame behind its rounded corners is the same (only for a frame this script made).
        if (e.data && e.data.type === 'PYCOPAD_THEME') {
          const frame = Array.from(document.querySelectorAll('iframe[data-lms-widget]')).find((f) => f.contentWindow === e.source);
          const background = e.data.payload && e.data.payload.background;
          if (frame && typeof background === 'string' && /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%\/]+\))$/i.test(background)) frame.style.background = background;
          return;
        }
        if (e.data && e.data.type === 'SYNC_HEIGHT') {
          const newHeight = e.data.payload?.height ?? e.data.height;
          if (SIZING.accepts(newHeight)) {
            const iframes = document.querySelectorAll('iframe[data-lms-widget]');
            iframes.forEach(iframe => {
              if (iframe.contentWindow === e.source) {
                if (iframe.__isManuallyResized) return;

                iframe.setAttribute('height', newHeight);
                if (typeof iframe.__updateToggleHeight === 'function') {
                  iframe.__updateToggleHeight(newHeight);
                } else {
                  const container = iframe.closest('.lms-widget-container');
                  if (container) {
                    container.style.height = newHeight + 'px';
                  } else {
                    iframe.style.height = newHeight + 'px';
                  }
                }
              }
            });
          }
        }
      });
    }

    // Notify that initial embeds are processed
    document.dispatchEvent(new CustomEvent('lms-widgets:init', {
      bubbles: true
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
