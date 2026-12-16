# Messages between a page and the pad

> **The source of truth is `src/protocol.ts`:** every message name, its payload type, and the numbers both sides share (`SIZING`). The pad posts to the page only through `postToPage`, so a message that is not defined there does not compile. The scripts a question page loads (`src/host/`, built into `public/`) import it too, so a message name or a number is written down once; `tests/protocol.test.ts` checks that no script writes a name out by hand and that each uses the messages it is for.

The pad runs in a frame of the page (a Moodle question, a start page, a marker's page) and talks to it with `postMessage`. Every message is `{ type, payload }`, the shape of the quiz protocol's and of PyNote's (`~/pynote/pynote/docs/CONTROL.md`, `PYPAD_CONTROL`), so one host can speak all of them.

Rules, as in PyNote: the pad trusts only the page that frames it, and a page trusts only the frame it made (`event.source`). The pad says nothing to its page unless the page asked, either by being the answer box's host (the first table) or with an option in the pad's address (the second).

## Answer box (the quiz protocol, from lms-widget-manager)

| message | from | meaning |
|---|---|---|
| `REQUEST_CONTENT` | pad | the pad has loaded: send the saved answer |
| `LOAD_CONTENT` `{ content, config }` | page | the saved answer to show, and whether the pad is read-only or not (`runMode`: attempt, edit, grade, review) |
| `SYNC_CONTENT` `{ content, msgId }` | pad | the answer as typed, to save |
| `SYNC_ACK` | page | the save worked; until it does the pad stays read-only |
| `ERROR_LOCKDOWN` | page | the save failed: lock the pad |
| `INSERT_CONTENT` `{ content }` | page | put this text in the pad (the Use buttons) |
| `SYNC_HEIGHT` `{ height }` | pad | the height the frame needs |

The answer's text format (code, then notes and output blocks) is in `src/answer-format.ts`.

## Which question this is (saved versions)

| message | from | meaning |
|---|---|---|
| `PYCOPAD_CONTEXT_REQUEST` | pad | which question am I in? Sent when the pad starts (an answer box only), and again after 1, 3 and 6 seconds until it is answered |
| `PYCOPAD_CONTEXT` `{ key }` | page | the name of the pad's Moodle answer box (such as `q123:1_answer`: attempt and question). The quiz script answers only a frame it made, and only that frame |

The pad keeps the saved versions of that question under the key (docs/HISTORY.md), and listens only to the page that frames it.

## Output (an option)

| message | from | when |
|---|---|---|
| `PYCOPAD_OUTPUT` `{ text, error }` | pad | after each run, if the address has `shareOutput=true` |
| `PYCOPAD_SETUP` `{ ok, checks: [{ id, ok, detail }] }` | setup page | when its checks have all run, if it is framed (docs/SETUP-CHECK.md); it also sends `SYNC_HEIGHT` for its own frame |

`text` is what the program printed. `error` is the error's text, or `null` if it ran without one. It is the shape of PyNote's `exec` result (`{ text, error, records }`), without `records`: Skulpt has no tables or plots, so there is nothing structured to add. `text` is data the student's code produced, so a page must not trust it for marks.

## Options in the pad's address

Options follow `#` (`/v1.2.0/#sync=true&rows=8`) or `?` (`/v1.2.0/?sync=true&rows=8`); the pad reads both (`src/address.ts`), and where a key is in both the one after `#` wins. The part after `?` is part of what a browser keeps a page under, so each set of options would be a page of its own, asked for again; the part after `#` is not, so every question that puts its options there asks for the same address and the browser keeps one copy. **From 1.2.0-rc.12 the quiz script and the toggle plugin always put them after `#`**; `?` is for a pad opened by hand and for older versions. The code (`#b=`, `#c=`) shares the `#` part, after any options: `#sync=true&rows=8&c=…`.

| option | meaning |
|---|---|
| `sync=true` | the pad is an answer box: it uses the quiz messages above |
| `rows=N` | the answer box's height in lines |
| `notes=true`, `saveOutput=true` | the notes view and the saved output (need `sync`) |
| `autorun=true` | run the code once the pad has loaded |
| `editor=cm6` | use the CodeMirror 6 code editor (docs/EDITOR.md); without it, the textarea editor |
| `shareOutput=true` | send `PYCOPAD_OUTPUT` after each run |
| `files=true`, `files=false` | the CODE bar: a name for the file (a quiet `untitled` until one is given; `.py` is added to a typed name unless it ends in `.py` or `.txt`), a download button, files dropped on the page, and the menu's file items (New file, Open file…, Download, Download as…). The code lives in the browser, so there is no saved or unsaved: Download makes a copy as a file, the same in every browser, and the only warning is before Open or New file replaces code that has changed since it was opened or downloaded. On by default for a pad that is the whole page, off by default in a frame; these turn it on in a frame, or off for the whole page. **Never on with `sync=true`**, whatever else is asked, so a dropped file cannot replace an answer. (`src/files.ts`, `src/file-bar.ts`) |
| `name=lab1.py` | the CODE bar's file starts with this name (cleaned like a typed one: no folder, `.py` added unless it ends in `.py` or `.txt`); a download uses it without asking, and the reader can still rename it. Only where the CODE bar is shown |
| `src=https://…/lab1.py` | where the CODE bar is shown, fetch the code from this web address (no cookies, no referrer; the host must allow other sites to read it, as GitHub raw files and jsDelivr do) and show it with the file's name from the address, or `name=`. Not used if the address holds the code (`#c=`, `#b=`). A file that cannot be loaded, is not text or is over 1 MB leaves the pad empty and says so in the notice line. Never with `sync=true` |
| `theme=dark`, `theme=light`, `theme=hc` | open in that theme, for this visit only: it is not saved over the reader's own choice (one the reader then picks is saved as usual). A name that is not a theme is ignored |
| `layout=side`, `layout=stack`, `layout=code` | open in that layout (side by side, stacked, code only), for this visit only, in the same way |
| `#b=<base64>`, `#c=<compressed>` | the code to start with (from a code image, from the Share button). Share copies only the code unless Settings has "Share the theme and layout as well as the code" on, and then adds `theme=` and `layout=` as showing now. It keeps any other options already after `#`, and adds `name=` when the file has a name (and drops `src=`, which the code in the link makes unnecessary). That setting is not shown where Share is not offered (`sync=true`) |

## Compared with PyNote

| | the pad (this repository) | PyNote |
|---|---|---|
| envelope | `{ type, payload }` | `{ type, payload }` |
| a page asks the app to do something | not yet | `PYPAD_CONTROL` `{ id, op, args }` and `PYPAD_CONTROL_RESULT` `{ id, ok, value \| error }` |
| the app tells the page something | `PYCOPAD_OUTPUT` (only if asked) | nothing yet: "no events are sent" (CONTROL.md section 5) |
| the result of a run | `{ text, error }` | `{ text, error, records }` |
| options | the address (`?autorun=true`) | the `settings` of the `load` request |
| names | unprefixed (the quiz protocol), `PYCOPAD_` | unprefixed (the quiz protocol), `PYPAD_` |

Where this is going (docs/IDEAS.md): options out of the address (the same cache problem, SETUP-CHECK.md), and the pad answering `PYPAD_CONTROL` for the operations that make sense for one file of Python (`state`, `run`, `exec`, `stop`, `reset`), refusing the rest with a sentence, so one helper (`pypad-control.js`) drives both.

## Theme background

When the pad is framed it sends `PYCOPAD_THEME { background }` (a CSS colour, the theme's page background) on load and whenever the theme changes. The quiz script sets that colour on the frame it made, so the rounded corners and edges behind the pad match the theme (dark or light), not a colour the page chose before the pad's own theme was known. Frames other scripts made (`pycopad.js`, `lms-toggle-plugin.js` used alone) do not yet listen for it.

## Frame height

The pad fills its frame, so it does not measure its content (measuring a box that is as tall as the frame includes the frame's own height: it can never shrink, and a margin added to it grows the frame on every report). Its height is a number that follows from the question: `rows` and the font size (`src/frame-sizing.ts`).

- The pad sends `{ type: 'SYNC_HEIGHT', payload: { height } }` once at the start (the page also takes it as the sign that the pad is up) and again only when the font size changes the number. A repeat of the last value is not sent. With no `rows` the height is 400 and does not change.
- The page's script (`window.PYCOPAD_SIZING` in `pycopad-mdl-quiz.js`, used by the toggle plugin too) holds the same numbers for the height before the pad has reported. `tests/quiz-script.test.ts` checks that the two agree for 0 to 79 rows.
- **One floor, 180 px.** The page does not obey a report that is not a finite number or is under it, so a pad in a hidden tab (which measures nothing) never collapses its frame. A manual resize is never below it either. No loader has a floor of its own. There is no ceiling: a question with many rows gets a tall frame.
- The page finds the frame by `event.source === iframe.contentWindow`, never by a field in the message, and writes the same height twice with no change.
- `e2e/frame-height.e2e.ts` tests it in Chromium, Firefox and WebKit with a page on another origin: the frame is as tall as asked and stays still for 3 seconds, a short question gets the floor, a tall one a tall frame, the font size moves the frame both ways, and a pad that never loads leaves the frame where the page put it.

## Kernel

`kernel=worker` in the pad's address (and `data-kernel="worker"` on the question's script, which adds it) runs Python in a web worker (docs/KERNEL.md): the Run button becomes Stop while the code runs. Without it, Skulpt runs on the page.
