# Testing in a real Moodle

`npm run test:moodle` runs the pad in the local Docker Moodle (the test site in `~/moodle-test`, shared with PyNote: see PyNote's `docs/MOODLE-TESTING.md` for starting it). It is by hand and never runs in CI: it needs Moodle up and a saved login, and takes about a minute.

**Once, and after Docker restarts.** Start Moodle, then save the logins (nobody types a password): `npm run moodle:login` in `~/pynote/pynote`. It makes a one-time token for each test user and keeps each session in a file there (`.moodle-session.json` for the admin). For a local test site only. If Moodle has only just started, open its front page once first so its caches are built, or the login can time out.

**Each time.** `npm run test:moodle` starts the dev server (building the scripts of `src/host/` first), puts a question's text in place (`e2e-moodle/prepare.php`, run in the container: it sets the text of question 7 of "PyNote quiz" and clears the preview attempts), and then, for each of the two strategies (the toggle, which is the default, and the plain swap), goes through a teacher's preview attempt:

1. the pad is in a frame from the dev server, tall enough (not under the least height) and the same height for three seconds;
2. typing in the pad and Run work, the output ends `>>> Finished`, and the code reaches Moodle's own answer box;
3. changing the pad's theme makes the frame behind it follow (the pad's `PYCOPAD_THEME` message);
4. opening the attempt again shows the code, loaded from Moodle.

`MOODLE_URL`, `MOODLE_CONTAINER`, `MOODLE_QUESTION`, `MOODLE_CMID`, `MOODLE_SESSION` (the saved login) and `PAD_SCRIPT` (the quiz script's address: point it at a published candidate to test that instead of the dev server) change the defaults. If Moodle is not running or there is no login, the tests skip and say what to do.

Not covered yet: a student's own session (the saved logins for `student1` and `student2` are there), the review page and the marker's view, the HTML answer format, TinyMCE and Atto saving the question text, the worker kernel, CodeMirror 6, and other browsers.
