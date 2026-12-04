# Code as an image

Shows code in a question as a picture, so a student cannot select or copy it. It is a static page in every release, so nothing is sent to a server.

## Making one

Open `https://pythoncodepad.com/v1.2/code-image` (any version folder from 1.2.0). It opens the pad with a Python helper loaded. Put the code between the triple quotes, press Run, and paste the line of the option you want into the question text. The output gives both: **Option 1**, the element below (PycoPad 1.2.0 or later; a note under it says why it needs no iframe or caching), and **Option 2**, the iframe form (any version, see below).

```html
<div data-code-image="Zm9yIHZhbCBpbiByYW5nZSg2KTo&amp;alt=A%20loop">Code, shown as an image by the PycoPad script</div>
```

The PycoPad script of the question (`pycopad-mdl-quiz.js`, from the same folder) draws it. When a page has one, the script loads `code-images.js` from its folder (about 3 kB), which replaces each element with the code drawn on a canvas. It needs no iframe and no request per image. A question with no pad still loads the script: the question builder adds it when the text has a code image.

For an exam, use an exact version (`/v1.2.0/`): the picture then never changes. `ALT` in the helper is read aloud by screen readers; empty, they hear only that it is code.

## The iframe form

Versions before 1.2.0 made only an `<iframe src=".../code-image#<payload>">`; the helper still prints it as option 2, for a question that has to load an older version. The question builder warns when a question has the element and the version it loads is older than 1.2.0 (the element would show as the placeholder text). The iframe still works (the page `code-image#<payload>` is in every release) and the builder still accepts it, but it costs a request per image and an iframe can be blocked or stripped. Use the element for new questions.

## What the payload holds

`<base64>&alt=<text>`: the code as URL-safe base64 (UTF-8, no padding), then an optional description, percent-encoded. It is the attribute of the element, and the part after `#` of the iframe's address. Blank lines at either end are dropped, and a tab is drawn as four spaces. The colours are the pad's.

The height is `ceil(lines × 22.4 + 40)` pixels, worked out in whole numbers (`(lines × 224 + 400 + 9) // 10`). The page draws it, so the helper no longer works it out.

The helper carries its own few lines of base64 because Skulpt's `base64` module is not implemented. `tests/code-image.test.ts` runs the helper in real Python and checks the page reads back the same code and description.

## What it does not stop

It stops selecting and copying. It does not stop a screenshot, a student who reads the attribute from the page source and decodes it, or a tool that reads text from a picture. A canvas has no text, so a student who uses a screen reader needs the code another way (the description helps only a little): plan for that through your usual adjustments.

The builder's "Use buttons on code blocks" option (the `moodle-pre-decorator.js` script) is the opposite of this: its buttons copy a code block into the pad. Do not turn it on for a question that is a code image. If a page loads that script for every question, add `data-no-use` to any `<pre>` that must not get a button: the script also decorates the blocks of a question that has an iframe.
