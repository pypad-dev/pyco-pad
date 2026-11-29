# The code editor

## The edit menu

The hamburger button before the logo opens a menu. It is a cell as tall as the toolbar, against the left edge, as wide as the line-number column below it. The menu scrolls in a short frame. In a read-only pad only the items that do not change the code stay available: Copy, Select all, Go to line, Settings and the shortcuts.

**Edit** (the browser does these; the menu names the key for this keyboard, Cmd on a Mac and Ctrl elsewhere): Undo, Redo, Cut, Copy, Paste, Select all. Cut and Copy are done by the browser from the click. A page cannot always read the clipboard, so Paste tries, and if the browser refuses it says "Your browser does not let a button paste. Press Cmd+V." (the right key for the keyboard). Pasted text has invisible characters removed, as Ctrl+V does.

**Lines** (work on the lines the selection touches, or the caret's line when nothing is selected, and leave the selection on them so tools can be used one after another):

| tool | what it does |
|---|---|
| Indent | adds four spaces to each non-blank line |
| De-indent | removes up to four spaces (or one tab) from each line |
| Comment | puts `# ` at the smallest indentation of the lines, so they stay lined up |
| Uncomment | removes one `# ` (or `#`) from each commented line |
| Duplicate line | puts a copy below, and moves the selection to it |
| Move line up / down | swaps the lines with the one above or below; nothing happens at the top or bottom |
| Delete line | removes the lines and one line break |

Blank lines are left alone by Indent and Comment, so no invisible trailing spaces appear. Comment on a line that is already a comment adds a second level, and Uncomment takes off one. Each tool is typed into the box as one edit, so Undo takes it back in one step.

**Fix** (the student asks for it; nothing is changed behind their back, and each says what it did in a line under the toolbar):

- **Fix special characters** turns characters that look like code but are not into the ones Python reads: non-breaking and other odd spaces become a space, curly quotes become straight, dashes and the minus sign become a hyphen, an ellipsis becomes three dots, and invisible marks are removed. It works on the selection, or on all the code. It exists because text copied from a web guide or a document often carries these, and Python then reports only "bad token" on code that looks right.
- **Tidy whitespace** turns leading tabs into four spaces and removes spaces at the end of lines.
- **Go to line** asks for a number and selects that line, scrolled to the middle (Python's errors give line numbers).

**Settings** opens the same panel as the gear, and **Keyboard shortcuts** lists the keys for this keyboard. The gear stays on the toolbar: font size and theme are accessibility controls that should be one click away.

It does not replace the browser's right-click menu: students look there for Cut, Copy and Paste, and a custom menu would not work by touch or keyboard.

**Tab** inserts four spaces. With text selected it indents the lines the selection touches; it never replaces the selection with spaces. **Escape then Tab**, or **Shift+Tab**, moves the focus on, so keyboard users are never trapped (Shift+Tab is not de-indent for that reason: use the menu). Backspace over indentation removes four spaces, except with Ctrl, Alt or Cmd held, where it deletes a word or a line as the browser does.

## Plain editor

Settings has **Plain editor: No syntax colours**. The code is then the textarea's own text, with no coloured layer drawn under a transparent box to keep in step with it. Tab, the edit tools, line numbers, auto-indent and saving work as before. The choice is kept in the browser (`py_ide_plain`), like the theme. Switching it off draws the colours again.

It is the editor with the fewest moving parts, for a student whose display has ever disagreed with their code or for an exam that wants nothing between the student and the text.

## Keeping the display and the text together

In the coloured editor the layer is checked against the textarea on focus, key-up, when the page returns and once a second, and redrawn (and the answer saved) if they differ. See the investigation in `docs/IDEAS.md` for what else is not covered.
