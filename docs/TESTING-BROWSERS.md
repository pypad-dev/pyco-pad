# Testing in browsers

Three layers, because no one tool covers everything.

## 1. Automated: Playwright (`e2e/`)

Real Chromium, Firefox and WebKit (Safari's engine), and two phone-sized screens with touch (iPhone 14, Pixel 7) for layout only.

```bash
npm run e2e                          # everything, in every browser (about 30 seconds)
npm run e2e -- --project=webkit      # one browser
npm run e2e -- -g "Tab indents"      # one test
npx playwright show-trace test-results/<folder>/trace.zip   # what happened in a failure
```

It starts the pad with Vite on port 5199 by itself. The first run needs the browsers: `npx playwright install chromium firefox webkit`.

What it checks, in **both editors** (textarea and CodeMirror 6) and every desktop browser: typing and running; Enter keeping the indent; Tab and Shift+Tab; Ctrl/Cmd+/ toggling a comment; Shift+Enter running; Escape then Tab leaving the editor (not WebKit: Safari does not Tab to buttons unless a system setting is on); the edit menu opening and closing. In every project: the three themes (and that the page behind the body takes the theme's colour), and that Clear, Close and Run stay on screen in a narrow screen.

It runs on every push (`.github/workflows/test.yml`, job `browsers`; a failure uploads the traces). It is not part of the release script, which runs the quick checks only.

**What it cannot tell you:** WebKit is close to Safari but not the same (iOS keyboards, touch selection, the iPad's behaviour); it does not run Safe Exam Browser or a screen reader; the phone projects are emulation (screen size, touch, user agent), not a phone.

**A frame on a page of its own** (`e2e/frame-height.e2e.ts`) covers the height. **A real Moodle** is `docs/TESTING-MOODLE.md` (`npm run test:moodle`, by hand).

**Not yet covered (add as the need comes):** the history viewer; paste with odd characters.

## 2. Real browsers and devices: BrowserStack or LambdaTest

Real Safari on a Mac, real iPads and iPhones, Android tablets and Chromebooks in a browser tab, and a tunnel to the local site. The same Playwright tests can run on them. Use when you need on-screen keyboards, touch selection or an iPad's Safari. Check whether the university already has a licence.

## 3. By hand: the checklist for each release candidate

Run on a question that loads the candidate (`/v<version>-rc.N/pycopad-mdl-quiz.js`), with and without `data-editor="cm6"`:

| Where | Look for |
|---|---|
| Safari on a Mac | typing, Tab, Cmd+/, Enter indent; paste; the edit menu; themes; the frame's edge colour |
| Firefox | the same |
| iPad (Safari), on-screen keyboard | tapping into the code, typing, the caret staying visible above the keyboard, selecting text by touch, Run, the layout in both orientations |
| Android tablet or Chromebook | the same |
| Safe Exam Browser | the quiz loads, the pad loads, typing and Run work, saving into Moodle works |
| VoiceOver (Mac) and NVDA (Windows) | the editor is announced as "Python code" with its help; the edit menu and Settings can be reached and used by keyboard; messages are read out (they are `role=status`) |
| A student's own device in a lab | a full attempt: type, run, navigate to another question and back, submit |

Write down browser, version, what was tried and anything odd under the release's notes; a problem found here that a test could have caught becomes a test in `e2e/`.
