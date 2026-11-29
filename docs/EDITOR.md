# The code editor

## The edit menu

The hamburger button before the logo opens a menu. It is a cell as tall as the toolbar, against the left edge, as wide as the line-number column below it. The menu scrolls in a short frame. In a read-only pad only the items that do not change the code stay available: Copy, Select all, Settings and the shortcuts.

**Edit** (the browser does these; the menu names the key for this keyboard, Cmd on a Mac and Ctrl elsewhere): Undo, Redo, Cut, Copy, Paste, Select all. Cut and Copy are done by the browser from the click. A page cannot always read the clipboard, so Paste tries, and if the browser refuses it says "Your browser does not let a button paste. Press Cmd+V." (the right key for the keyboard). Pasted text has invisible characters removed, as Ctrl+V does.

**Lines** (work on the lines the selection touches, or the caret's line when nothing is selected, and leave the selection on them so tools can be used one after another):

| tool | key | what it does |
|---|---|---|
| Indent | Tab | adds four spaces to each non-blank line |
| De-indent | Shift+Tab | removes up to four spaces (or one tab) from each line |
| Toggle comment | Ctrl+/ (Cmd+/ on a Mac) | puts `# ` at the smallest indentation of the lines so they stay lined up, or takes one `# ` off each line when every line that has anything on it is already a comment |

Blank lines are left alone, so no invisible trailing spaces appear. Commenting a line that is already a comment (when other lines are not) adds a second level, and toggling again takes off one. Each is typed into the box as one edit, so Undo takes it back in one step. Ctrl+/ works on keyboards that need Shift to type a `/`, and is not taken for AltGr (Ctrl+Alt).

**Settings** opens the same panel as the gear, and **Keyboard shortcuts** lists the keys for this keyboard. The gear stays on the toolbar: font size and theme are accessibility controls that should be one click away.

It does not replace the browser's right-click menu: students look there for Cut, Copy and Paste, and a custom menu would not work by touch or keyboard.

**Tab** inserts four spaces, and with text selected it indents the lines the selection touches; it never replaces the selection with spaces. **Shift+Tab** de-indents. So that keyboard users are never trapped, **Escape then Tab** (or **Escape then Shift+Tab**) moves the focus on instead, and the editor's description for assistive technology says so. Backspace over indentation removes four spaces, except with Ctrl, Alt or Cmd held, where it deletes a word or a line as the browser does.

## Plain editor

Settings has a checkbox, **Disable syntax highlighting**. The code is then the textarea's own text, with no coloured layer drawn under a transparent box to keep in step with it. Tab, the edit tools, line numbers, auto-indent and saving work as before. The choice is kept in the browser (`py_ide_plain`), like the theme. Switching it off draws the colours again.

It is the editor with the fewest moving parts, for a student whose display has ever disagreed with their code or for an exam that wants nothing between the student and the text.

## Keeping the display and the text together

In the coloured editor the layer is checked against the textarea on focus, key-up, when the page returns and once a second, and redrawn (and the answer saved) if they differ. See the investigation in `docs/IDEAS.md` for what else is not covered.

## The CodeMirror 6 editor (a trial)

The pad has two code editors. The **textarea editor** is the default: a transparent textarea over a coloured layer that is redrawn from it. The **CodeMirror 6 editor** shows the document it edits itself, so there is no second layer to keep in step, and it has an undo history of its own. Ask for it with `data-editor="cm6"` on the question's script tag (which adds `editor=cm6` to the pad's address), or open the pad with `?editor=cm6`:

```html
<script src="https://pythoncodepad.com/v1.2.0-rc.6/pycopad-mdl-quiz.js" data-create-pad data-strategy="default" data-editor="cm6"></script>
```

Both editors sit behind one interface (`src/code-editor.ts`) and share the rules for Tab, Shift+Tab, Ctrl/Cmd+/, Enter and Backspace (`src/edit-tools.ts`, `src/indent.ts`), paste cleaning, read-only, the plain (no colours) setting, the themes, the edit menu, saved versions and the history bar. What is the same to a student: every key and menu item in this page. What is different: the text on show is the document (it cannot disagree with what is saved), Undo and Redo are CodeMirror's (a load of the saved answer is not something Undo takes back), and the line numbers are CodeMirror's own (as wide as the textarea editor's, so the hamburger lines up with them).

**Colours.** The editor's colours are the pad's own variables (`--bg-panel`, `--code-text`, `--token-control` and the rest), so the three themes (dark, light, high contrast) apply to it exactly as to the rest of the pad, with nothing to switch. CodeMirror's ready-made themes (One Dark and the many third-party ones) would style the editor but not the toolbar, output panel and dialogs around it, would need switching in step with the pad's theme, and have no high contrast; they could be offered later as an extra choice of editor colours.

**What it costs.** The pad's script grows from about 24 kB to about 381 kB (129 kB gzipped) because CodeMirror and its Python language are in it, whichever editor is used. It is kept by the browser like the other files (the setup check loads it). Loading CodeMirror only when `editor=cm6` is asked for would bring the default back to its old size (docs/IDEAS.md).

**Not done / not tried.** Browsers other than Chromium, a tablet or phone (a contenteditable differs from a textarea there), a screen reader, high contrast, Safe Exam Browser. No automatic closing of brackets or other extras: it follows the textarea editor.

**Themes mirror VS Code.** The three themes use VS Code's own colours: dark is Dark+, light is Light+, high contrast is High Contrast. Words are coloured by what they are, as VS Code does: control keywords (`if`, `for`, `return`, `import`, `from`, `with`, `as`) one colour; `def`, `class`, `lambda`, `and`, `or`, `not`, `in`, `is`, `None`, `True`, `False`, `self` another; functions (the name after `def`, any name before a bracket, built-in functions such as `print` and `len`); types (the name after `class`, built-in types such as `int`, `str`, `range`); variables; strings; numbers; comments; decorators. The textarea editor's highlighter (`src/highlight.ts`), the code images (`src/code-image/render.ts`) and CodeMirror's highlight style (`src/cm-editor.ts`) read the same palette. CodeMirror cannot tell a built-in function or type from another name without more code, so there it colours by its grammar (a call is a function, a class name a type).

**Messages.** Every message under the toolbar has an x to dismiss it at once; otherwise it clears after a few seconds.
