# How the pad is put together

`src/main.ts` only reads the address and assembles the parts; each part does one job and can be changed and tested alone.

| Part | Job |
|---|---|
| `code-editor.ts` | The `CodeEditor` interface. `editor.ts` (textarea) and `cm-editor.ts` (CodeMirror 6) implement it; nothing else knows which one is in use. |
| `edit-tools.ts`, `indent.ts`, `paste.ts`, `shortcuts.ts` | Pure rules on text (indent, comment, auto-indent, paste cleaning, key names). No page needed. |
| `highlight.ts`, `code-image/` | Syntax colours for the textarea editor and for code images, from the same palette as `style.css`. |
| `runner.ts`, `output-view.ts`, `kernel/` | `Runner` runs the code in an engine (the `Kernel` interface: Skulpt on the page, or in a worker) and shows what happens in the output panel (`OutputView`). See docs/KERNEL.md. |
| `answer-panel.ts` | The code, output and notes as one answer (what is saved and loaded). |
| `protocol.ts`, `host-link.ts`, `host-sync.ts`, `status.ts` | The messages between the pad and its page (every name and payload, and `postToPage`, the one place the pad posts), and the link: loading and saving the answer, read-only states (docs/PROTOCOL.md). |
| `saved-versions.ts`, `history.ts`, `history-bar.ts`, `context.ts` | Versions kept in this browser, and the viewer (docs/HISTORY.md). |
| `settings.ts`, `theme.ts`, `font-size.ts` | The Settings panel: theme, plain editor, font size, each kept in this browser. `theme.ts` also tells the frame its background. |
| `frame-height.ts` | Tells the frame how tall the pad needs to be. |
| `share-link.ts` | Code in the address (`#c=`, `#b=`) and the Share button. |
| `edit-menu.ts`, `notice.ts`, `layout.ts` | The hamburger menu, the message line, the panel layout. |

**What still ties parts together:** the elements in `index.html`, found by id (each part names the ones it uses), the state classes on `body` (`uses-cm6`, `plain-editor`, `viewing-history`, `is-embedded`, the themes) that `style.css` reads, and the message names in docs/PROTOCOL.md, which the scripts in `public/` write out separately.
