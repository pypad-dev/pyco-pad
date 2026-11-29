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
