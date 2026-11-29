# Saved versions

The pad keeps versions of a student's answer in their own browser, so work can be recovered when a student says it changed or was lost: after a crash, a reload, a mistake, or a fault. A proctor at the student's computer can look through them during the quiz, before anything is submitted (Moodle's own attempt history is only readable by teachers after the attempt).

## For the student or proctor

Settings has a **See saved history** button. It only appears where versions are being kept (see "What it needs"); it closes Settings and opens the bar, which is not remembered between page loads. The bar is one line at the bottom of the pad:

- **◀ older**, a select of **Latest** and then the time of each saved version (newest first; hover for why it was taken), **newer ▶**, and **Close**;
- choosing a version puts a **blue bar across the whole pad**, above the code and the output, on one line: arrows, **Previous version: 08:30:34**, **Restore** and **Back**;
- the version is shown **read-only over the code**. Its text is real text in the page: it can be selected and copied with the usual keys (to take just one function from it, say), without restoring anything;
- while it is shown the code box underneath is switched off (`inert`), so nothing typed can land in code that is not on show, the code and what is saved to Moodle are not touched, the line numbers are hidden (they are the current code's), and Run is off;
- **Restore** puts the version back as the answer (and Moodle saves it), and says "Restored the version from 08:30:34. Your code from before is saved as 08:35:10." under the toolbar. It asks nothing first: restoring cannot lose work, because the code as it was is taken as a version before the new one goes in, and it is named in that message. It is not offered in a read-only pad;
- **Back** (or Escape, or choosing Latest, or stepping newer past the newest) returns to the current code.

## When a version is taken

When the answer opens (what Moodle gave), on each Run (before it runs), when the page is left (hidden or closed; a best effort, as browsers do not promise this), every 30 seconds while the code is changing, before a restore, and after the display had to be repaired (docs/EDITOR.md). The text kept is exactly what is saved to Moodle: the code, with the notes and output blocks when those are switched on.

A version identical to the newest is not kept again: it keeps its time (when that text was first seen), and a version taken by the timer is relabelled as the run, load or leave that found it unchanged. Nothing is kept if there is nothing in the answer yet.

## Limits, and why

- At most **200 versions** and **1,000,000 characters** for one question. Over that, the oldest timer versions go first, then the oldest of all; the newest is never dropped. Every run, load and restore is kept in preference to the timer's.
- A question's versions are removed once its newest is **a day old**, whenever any pad in this browser opens, so a shared lab computer does not keep the last student's work.
- If the browser's storage is full, the newest half is kept. If it will not keep anything (a private window, blocked storage), the button does not appear.
- Versions are whole texts, not differences: answers are small (about 5 kB), and differences are more to get wrong for no real gain.

## What it needs

The pad keeps versions under a key for the question: the name of the Moodle answer box, such as `q123:1_answer`, which holds the attempt and the question. The page that frames the pad (the quiz script) gives it when asked (`PYCOPAD_CONTEXT_REQUEST` and `PYCOPAD_CONTEXT`, docs/PROTOCOL.md), for both the "default" and the "toggle" strategies. A pad with no such page (opened on its own) keeps nothing.

Versions are stored in the pad's own browser storage (`localStorage`). A pad in a frame of another site gets storage separate from the site's own (Chrome and Firefox), and Safari and Safe Exam Browser may restrict or clear it; where the browser says no, the button does not appear. It lives on that browser on that device only: a different browser or device has none, and clearing site data removes it. It is a recovery tool and a help to a proctor, not tamper-proof evidence.

## Not done

Forcing a Moodle save on each Run, so that the version also exists in Moodle's own attempt history (from Moodle's quiz autosave in the page, which is an internal function and would need testing per Moodle version); a Download button for a proctor; a pad log in the answer. See docs/IDEAS.md.
