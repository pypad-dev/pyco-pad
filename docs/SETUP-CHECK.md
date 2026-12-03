# Setup check

A page that loads what a release needs into the browser and reports each step, so a school network that refuses some connections is found **before** a test and not during it. The check students see at the start of an attempt is the start-page check (docs/START-CHECK.md); this is the fuller one, and the one a teacher or a technician can open on its own.

Its shape follows PyNote's setup page (the same list of steps, summary, details and "Run again"), with the checks PycoPad has: its files and its Python engines. PycoPad has no Pyodide and no packages to check.

## What there is

| Part | What it does | Where |
|---|---|---|
| **List of files** | Each folder has `files.json`: every file in it, with sizes (written by the release). | `scripts/assemble-site.mjs` |
| **Setup page** | Fetches every file in `files.json`, asks the browser whether it kept them (`only-if-cached`), and starts each Python engine in a hidden frame of the pad, which runs `print("ok")`. Lists each step and whether it passed. | `public/setup.html` and `src/host/setup.ts` (built to `setup.js`), served at `<folder>/setup` |
| **In the course page** | `data-preload` on the quiz script puts the setup page in a frame where the script is, and the script also loads the scripts the course page itself uses. | `src/host/quiz.ts` (`showSetupCheck`) |

## Using it

On a Moodle page students open **before** the test, with the exact version the quiz uses:

```html
<script src="https://pythoncodepad.com/v1.2.0/pycopad-mdl-quiz.js" data-preload></script>
```

It has to be in the course page itself. A browser stores a file for the page and frame that asked for it, so opening pythoncodepad.com directly stores nothing for the Moodle page. Opened on its own, the page still runs and reports what this network allows, but does not prepare a course page (it does not say so on the page).

### Choosing what runs

`data-preload` takes a value: the names of the checks, separated by spaces. The same text works on the page: `…/setup?load=files+worker`. Checks run in this order whatever order they are written in, each once. Nothing named means all of them.

| Check | What it does |
|---|---|
| `files` | fetches every file in the folder's `files.json`, then asks the browser for each from its own store |
| `image` | draws an example code image (`print("ok")`), the same way a question's code images are drawn |
| `skulpt` | starts the Python engine on the page, in a frame of the pad, and runs a statement; that frame stays on the page as the example pad |
| `worker` | the same with `kernel=worker` (docs/KERNEL.md): checks that the network and the browser allow a worker |

A name that is not a check is shown as a failed step; the others still run. To add a check, add it to `CHECKS` in `src/host/setup-load.ts`, with a case in `tests/setup-load.test.ts` (a new one that is not a Python engine also needs its function in `src/host/setup.ts`).

`?start=0` opens the page without running it (press **Run again**).

## What it reports

The page is called **PythonCodepad Setup** (the name students and teachers know) and wears the pad's theme: dark, light or high contrast, as chosen in the pad's Settings and kept in this browser. It shows an example code image and the example pad that has run, so a person can see what a working page looks like.

A summary first: one line (*All checks passed.* or *N checks reported a problem.*) and, under it, a line for each problem. **Technical details** (closed until opened) holds the table of every check with its result and detail, and the list of every program file with whether it loaded and was stored. The tags under *Checks* gain a tick as each passes. The heading names the release (`version.json`).

`files` reports `N loaded, M stored`:

- **N loaded, N stored**: the browser has every file.
- **only M stored**: the browser is set to clear stored files (a private window, a wiped lab profile, a small quota). Caching cannot help there.
- **K of N not loaded**, with the first names: the network or firewall refused them. Give the list to whoever runs the network.
- **cannot report whether they are stored**: the files loaded; this browser cannot be asked.
- **No list of files for this version**: the folder has no `files.json` (before 1.2.0, or a development copy).

An engine check passes only if the pad in the frame ran the statement without an error and printed `ok`. A failed start (a blocked worker, a script that did not load) shows as the error the pad gave, or as a time-out after 90 seconds.

When framed, the page tells the course page how it went, `PYCOPAD_SETUP { ok, checks }`, and its height (`SYNC_HEIGHT`) so the frame is as tall as the page needs (docs/PROTOCOL.md). The "Copy iframe HTML" button gives the HTML to put this page, with the same choice of checks, in another page.

## What it does not cover

- The pad's own page is asked for with the question's options in its address (`/v1.2.0/?sync=true&rows=8&notes=true`), and a browser keeps each address separately, so the first question with a given set of options fetches that one small page (about 7 kB) when it first appears. Everything else the pad uses is already kept by the check. Moving the options out of the address would let one kept page serve every question: see docs/IDEAS.md.
- The browser may still drop files (disk pressure, a clear-data setting). Run the check close to the test.
- Not verified against a real firewall: a check that the quiz starts with the network to the site blocked after the setup page has run is still to do.
