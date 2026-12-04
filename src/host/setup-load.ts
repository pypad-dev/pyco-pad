// Which checks the setup page runs (docs/SETUP-CHECK.md). Every check is an entry in CHECKS, so the page knows nothing about any one of them: another thing to load or start is one
// entry here (and a line in the docs and the tests). `load` is words separated by spaces, from the address (`?load=files+worker`), which `data-preload="…"` on the quiz script passes on.

export interface Check {
  id: string;
  label: string;
  /** For a Python engine: the address options of the pad frame that starts it (docs/PROTOCOL.md). Absent for a check that is not an engine. */
  engine?: string;
  /** For an engine: its frame stays on the page, as the example pad, instead of being removed when it has run. */
  show?: boolean;
}

export const CHECKS: readonly Check[] = [
  { id: 'files', label: 'Program files' },
  { id: 'image', label: 'Code image (code-images.js)' },
  { id: 'skulpt', label: 'Python engine', engine: '', show: true },
  { id: 'worker', label: 'Python engine in a worker', engine: 'kernel=worker' },
];

/** What runs when nothing is asked for. */
export const DEFAULT_LOAD = CHECKS.map((c) => c.id).join(' ');

/** A check asked for: the entry, or just its name and what is wrong with it (a name that is not in CHECKS is a failed row, not an error). */
export type Asked = { check: Check; error: null } | { check: { id: string; label: string }; error: string };

/** The checks asked for, in the order of CHECKS (each once, whatever the order or repeats in the text); names that are not checks come last, each with an error. */
export function parseLoad(text: string): Asked[] {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const known = CHECKS.filter((c) => words.includes(c.id)).map((check): Asked => ({ check, error: null }));
  const unknown = [...new Set(words.filter((w) => !CHECKS.some((c) => c.id === w)))].map((id): Asked => ({ check: { id, label: id }, error: 'unknown check' }));
  return [...known, ...unknown];
}
