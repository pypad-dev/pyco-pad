# Ideas

Things talked about and left for later. None of this is decided or planned; each has what it would involve and what was said for and against.

## Copying and the question text

- **A "Use selection" button.** Select text by hand anywhere in the question (a sentence, an inline `code` snippet) and a small button next to the selection copies it and inserts it into the pad, as the Use button does for a whole code block. Covers text that has no block of its own. Would live in `moodle-pre-decorator.js` (the copy policy plugin, docs/COPY-POLICY.md), probably as a `selectionchange` listener inside questions that have a pad.
- **A lock that still allows selecting.** Text can be highlighted and read, but copy, cut and drag are blocked. Weak: anything highlightable can be copied with the keyboard shortcut anyway. Only worth it if "no selecting at all" is too harsh for readers.
- **A real clipboard check for the Use button.** The copy tries three methods and says "Not copied" if none worked, but this has only been shown in tests and a preview where the clipboard could not be read. Try it in the browsers students use (and in Safe Exam Browser) and note which method works where.

## Code images

- **Server-side encryption (not recommended).** A Worker holding a secret decrypts a sealed address and returns a PNG, so view-source shows nothing readable. Raises the bar from "decode base64" to "OCR or screenshot", which is the realistic route anyway. Costs: the site stops being static, an SVG-to-PNG renderer with embedded fonts, a secret that must live forever (rotating it breaks every old exam), and the code travels to the server (in logs). A passphrase in the embed code adds nothing.
- **Author recovery page.** A page that takes a passphrase and decrypts a sealed copy back to the original text, entirely in the browser (Web Crypto, no server). Useful when the source of a code image is lost. Cheap and separate from the server idea.
- **Accessible alternative.** A canvas has no text, so a screen reader user cannot read the code. The optional description helps only a little. Needs a plan through the usual adjustments route; possibly a flag that shows the code as text on request.
- **A light theme, and a font size,** for the image.
- **A maker without Python.** The Python helper runs in the pad. A plain form on the page that does the same would suit authors who do not want to run code.

## The pad

- **Local history and undo that survives navigating away.** Discussed early: it must never become a second source of truth next to Moodle's saved answer. Would need a lease so that two windows on the same question cannot both write.
- **A blinking or pulsing `_` in the logo** to show that saves are happening. Unclear whether it would distract; a one-shot pulse on each acknowledged save is the quieter version.
- **Full-screen notes** as a layout state. Decided against: it hides the code, which is what is marked, and it adds a fourth state to the layout button. A higher drag limit (95%) gives most of it.
- **Accessibility, still open:** the output as `role="log"`, labels on every icon button, a visible focus ring on the editor, lighter line numbers.
- **Check where `postMessage` is trusted.** The pad posts with `'*'` and does not check the sender's origin or source on what it receives.
- **The embed's first height** (`115 + rows × 24`) was not updated for the bars that were removed; the pad corrects it on load, so there is a brief jump.
- **Light and high-contrast themes** and **touch dragging** of the divider have not been tried with the newer layout, the notes view and the rail.

## Releases and the site

- **Keep candidates until they are replaced on purpose.** A new candidate currently removes the one before it, so a question that points at an old candidate breaks. A short list of kept candidates would avoid that, at the cost of more folders.
- **Redirect http to https** at the Cloudflare zone ("Always Use HTTPS"), since the site answers a plain http address with a 404.
- **A "this version has code images" check in the builder,** so a question that uses one cannot be exported with a version older than 1.1.

## Pad options out of the address

The pad's page is asked for as `/v1.2.0/?sync=true&rows=8&notes=true`, so a browser keeps a separate copy for each combination and the setup check cannot load them all in advance. Passing the options after `#` (the fragment is not part of what is kept) would let one kept page serve every question. It touches `src/main.ts` (where the options are read), the quiz script and the toggle plugin (which build the address), and the pad's own `#c=` / `#b=` code forms, which share the fragment. Older pages that still use the query would need to keep working.

## Marking from the page

`PYCOPAD_OUTPUT` (docs/PROTOCOL.md) tells a page what a run printed, and is the start of a way for a marker's page to read what an answer does. Marking needs more: run tests the student has never seen against the answer (`exec`, as in PyNote's `PYPAD_CONTROL`, docs/CONTROL.md in ~/pynote/pynote), a time limit for a runaway loop (Skulpt's execution limit, now on only in Safe Mode), and a `stop`. The tests belong on the marker's page, never in the student's, and a mark stays a suggestion for the marker. A 1.3.0 job, with the manager's "Run tests on all answers".

## Undo that survives leaving the page

Moodle reloads the pad's frame whenever a student moves to another page of the quiz, so the browser's own Undo is gone on return. The saved versions list (a history bar) gives a coarse way back: whole versions at each run, load, leave and 30 seconds. Keystroke-level Undo across a reload needs the editor to own its undo history. CodeMirror 6 can do that (its history can be written out and read back; it would be stored with the same key as the versions and used only if its last text matches what Moodle loaded). With a plain textarea it would mean writing our own undo stack, which I would not do.

## Left out of the edit menu (in 1.2.0-rc.3)

Release 1.2.0-rc.3 (commit bfaac77, tag `pad-v1.2.0-rc.3`) also had Duplicate line, Move line up and down, Delete line, **Fix special characters** (non-breaking spaces, curly quotes, dashes and the like made plain, with a count), Tidy whitespace and Go to line. They were taken out again to keep the menu small. The problem Fix special characters answered is still open: text pasted from a web guide often carries characters that look like code but are not, and Python then reports only "bad token". If it comes back, the code and its tests are in that commit.

## Saved versions: what is not done (docs/HISTORY.md)

- **A Moodle save on each Run.** Moodle's quiz autosave in the page has a `save_changes` function (mod/quiz/yui/src/autosave); calling it when a Run is taken would put that version in Moodle's own attempt history too, which survives a change of browser. It is an internal function, so it would be tried, with errors swallowed, and tested on each Moodle version used.
- **A Download button** that saves all the versions as a text file, for a proctor to attach as evidence (may be blocked in a frame or in Safe Exam Browser).
- **A pad log in the answer** (a comment block of events: paste sizes, display repairs, failed saves, restores), which would ride into Moodle's history.

## CodeMirror 6: next steps (docs/EDITOR.md)

- **Load it only when asked for.** CodeMirror is about 357 kB of the pad's 381 kB script. Loading it with a dynamic import when `editor=cm6` is given would keep the default pad at its old size; `main.ts` would need to start once the editor has loaded.
- **Undo that survives leaving the page.** CodeMirror's history can be written out and read back; it would be kept with the saved versions and used only when its last text equals what Moodle loaded. This is the "undo across quiz navigation" idea above.
- **A choice of editor in the question builder and in Settings**, and a `data-editor` default per quiz; and then the default itself, once Firefox, Safari, a tablet, a screen reader and Safe Exam Browser have been tried.
- **Other editor colours**, as an extra choice (One Dark and similar), if students ask.

