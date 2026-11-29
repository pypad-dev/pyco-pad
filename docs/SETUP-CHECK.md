# Setup check

The optional extra: it counts and loads every file of the version. The check students see before an attempt is the start-page check (docs/START-CHECK.md).

A page in the course that loads everything a quiz needs, so each student's browser keeps it, and shows whether that worked. Made for labs where a school firewall interferes with some connections to the site: after the check, the rest of the quiz comes from the browser's own store.

## Adding it

Put this on a Moodle page (or a label, or the first question) that students open before the quiz, using the exact version the quiz uses:

```html
<script src="https://pythoncodepad.com/v1.2.0/pycopad-mdl-quiz.js" data-preload></script>
```

It shows a box where the script is. The box fills a bar as it loads each file of the version, then says one of:

- **Ready: all N files are kept on this computer.** The browser has them.
- **Loaded all N files, but this browser kept only M.** The browser is set to clear stored files (a private window, a lab profile that is wiped, a low disk quota). Caching cannot help there.
- **Could not load K of N files**, with the first few names. The firewall or network refused them: show this to whoever runs the network.
- **This browser cannot say whether it kept them.** The files loaded; the browser has no way to be asked.

Under the box, a line says whether the scripts the course page itself loads (`pycopad-mdl-quiz.js`, `lms-widget-manager.iife.js`, `lms-toggle-plugin.js`, `moodle-pre-decorator.js`, `code-images.js`) loaded.

## Why it is a frame, and why it must be in the course page

A browser keeps a file for the page that asked for it, and for the frame it was asked in, not for the whole site. Visiting pythoncodepad.com directly keeps nothing for a course page. So the box is a frame of the site's `setup` page (`setup.html`) inside the course page, which asks for the files the way the pad's own frame does, and the course page asks for its own scripts itself. Opened on its own, `setup` says so and checks nothing.

## What it loads

Every file in `files.json` of the version (written by each release). The release's headers (`_headers`) let any page read the folder and keep an exact version for a year, a moving folder (`/v1.2/`, `/latest/`) for six hours.

## What it does not cover

The pad's own page is asked for with the question's options in its address (`/v1.2.0/?sync=true&rows=8&notes=true`), and a browser keeps each address separately, so the first question with a given set of options fetches that one small page (about 7 kB) when it first appears. Everything else the pad uses (its script, styles and Skulpt, about 1 MB) is already kept by the check. Moving the options out of the address would let one kept page serve every question: see docs/IDEAS.md.
