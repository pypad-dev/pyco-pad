# Start-page check

A check for the quiz's **Start attempt** page: before a student begins, they see that the code boxes load and that Python runs, or are told to find an invigilator. It tests what failed in labs where a school firewall interfered with some connections to the site.

## Adding it

Put this in the quiz's Description (the question builder's Settings shows it with the version you chose):

```html
<p data-pycopad-fallback>This test uses a Python code pad. Below this message you should see two boxes: an example of "hello world" code, and a code pad you can use to write and test Python. If you do not see both boxes, please tell an invigilator before you start.</p>
<script src="https://pythoncodepad.com/v1.2.0/pycopad-mdl-quiz.js" data-start-check></script>
```

Use the exact version the questions use (an exam: `/v1.2.0/`). The page keeps files per site, so what loads here is what the attempt pages use.

## What the student sees

- **The script cannot load** (blocked, refused, a certificate error): nothing runs and the paragraph stays. It is the page's own text, so it needs no script. This is the case that left students with a plain box.
- **The script runs:** it hides every `[data-pycopad-fallback]`, and shows a status line, a code image of `print("hello world")` and a pad that runs it.
  - grey **Checking…**;
  - green **The Python code pad has loaded and run. Both boxes below are working.** when the code image is drawn, the pad's output is exactly `hello world` with no error, and the scripts the questions' pages use have loaded;
  - red **Not working: <the example code box, the code pad and/or the page scripts (their names)> did not load. Tell an invigilator before you start.** if that has not happened after 20 seconds.

Under the status line is a small line for finding a fault: **Version 1.2.0, loaded from https://pythoncodepad.com/v1.2**. The folder in the address can be a moving one (`/v1.2/`, `/latest/`), so it also says which release that came to (`version.json`, written into every folder by the release). A person reporting a problem can read it out. The pad's Settings has the same: **Version**.

The page scripts (`pycopad-mdl-quiz.js`, `lms-widget-manager.iife.js`, `lms-toggle-plugin.js`, `moodle-pre-decorator.js`, `code-images.js`) are loaded by the check itself, so the browser keeps them for the attempt even though a start page has no pad of its own to need them.

The check is a signal for the student, not a lock: nothing stops them starting the attempt.

## How the pad reports

The pad does nothing to its page unless asked, with two options in its address:

| option | meaning |
|---|---|
| `autorun=true` | run the code once the pad has loaded (the code is in the address after `#b=`, as the code-image helper makes it) |
| `shareOutput=true` | after each run, post `{ type: 'PYCOPAD_OUTPUT', payload: { text, error } }` to the page that frames the pad |

`text` is what the program printed (no timing line); `error` is the error's text, or `null` if it ran without one: the shape of PyNote's `exec` result. All the messages are in [PROTOCOL.md](PROTOCOL.md). The page accepts it only from its own frame (`event.source`). It is the same shape as the quiz protocol's messages (`{ type, payload }`).

The output is what the student's code printed, so a page must treat it as data: a program can print anything, `hello world` included. For the check that does not matter. For marking, rely on tests that run on the marker's page, not on printed text (docs/IDEAS.md).

The check frame is the pad without an answer to save (no `sync`), so it takes nothing from the student and saves nothing.

## Changing the wording

Every sentence of the check and of the setup box is in `window.PYTHON_IDE_STRINGS` (top of `pycopad-mdl-quiz.js`). A page that sets that object before the script loads, with just the strings it changes (a translation, a local instruction), keeps the rest as they are.

## What the check does not do

It does not count or load every file (that is the optional setup box, `data-preload`, docs/SETUP-CHECK.md), and it checks this computer's connection at the time, not later in the exam. With the release's long cache (docs/RELEASING.md) a page that loaded once keeps what it needs for the rest.
