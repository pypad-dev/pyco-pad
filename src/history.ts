// Saved versions of a student's answer, kept in this browser so work can be recovered (docs/HISTORY.md). Each is the text that is saved to Moodle (the code, with any
// notes and output blocks), with the time and why it was taken. They are kept under the question's own key, so another attempt or question has its own, and they expire.

export type Reason = 'load' | 'run' | 'leave' | 'timer' | 'repair' | 'restore';

export interface Snapshot {
  /** When this version was first seen (milliseconds). */
  at: number;
  reason: Reason;
  text: string;
}

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

const PREFIX = 'pycopad:history:';
/** At most this many versions of one question are kept. */
export const MAX_SNAPSHOTS = 200;
/** And at most this much text (the size of storage is limited, and answers are small). */
export const MAX_CHARS = 1_000_000;
/** A question's versions are removed once the newest is this old: a shared computer should not keep the last student's work. */
export const EXPIRES_MS = 24 * 60 * 60 * 1000;

const isSnapshot = (value: unknown): value is Snapshot => {
  const s = value as Snapshot;
  return !!s && typeof s.at === 'number' && typeof s.text === 'string' && ['load', 'run', 'leave', 'timer', 'repair', 'restore'].includes(s.reason);
};

export class HistoryStore {
  constructor(
    private storage: Storage,
    private key: string,
    private now: () => number = Date.now
  ) {}

  /** Whether the browser lets the page keep anything (private windows, blocked storage and a full disk say no). */
  available(): boolean {
    try {
      this.storage.setItem(PREFIX + 'probe', '1');
      this.storage.removeItem(PREFIX + 'probe');
      return true;
    } catch {
      return false;
    }
  }

  /** The versions, newest first. */
  list(): Snapshot[] {
    return this.read().reverse();
  }

  /**
   * Keeps this text as a version. The same text as the newest is not kept again: it keeps its time, and a timer version becomes the run, load or leave
   * that found it unchanged. Past the limits the oldest timer versions go first, then the oldest of all. Says whether it could keep anything.
   */
  record(text: string, reason: Reason): boolean {
    const versions = this.read();
    const newest = versions[versions.length - 1];
    if (newest && newest.text === text) {
      if (newest.reason === 'timer') newest.reason = reason;
    } else {
      versions.push({ at: this.now(), reason, text });
    }
    return this.write(this.trim(versions));
  }

  /** Removes the versions of every question whose newest is older than a day (including this one's). */
  pruneStale(): void {
    const keys: string[] = [];
    for (let i = 0; i < this.storage.length; i++) {
      const name = this.storage.key(i);
      if (name && name.startsWith(PREFIX) && name !== PREFIX + 'probe') keys.push(name);
    }
    for (const name of keys) {
      const versions = this.parse(this.storage.getItem(name));
      const newest = versions[versions.length - 1];
      if (!newest || newest.at < this.now() - EXPIRES_MS) this.storage.removeItem(name);
    }
  }

  private trim(versions: Snapshot[]): Snapshot[] {
    const size = () => versions.reduce((sum, v) => sum + v.text.length, 0);
    while (versions.length > 1 && (versions.length > MAX_SNAPSHOTS || size() > MAX_CHARS)) {
      const timer = versions.findIndex((v, i) => v.reason === 'timer' && i < versions.length - 1);
      versions.splice(timer === -1 ? 0 : timer, 1);
    }
    return versions;
  }

  private parse(raw: string | null): Snapshot[] {
    try {
      const data = raw ? JSON.parse(raw) : [];
      return Array.isArray(data) ? data.filter(isSnapshot) : [];
    } catch {
      return [];
    }
  }

  private read(): Snapshot[] {
    try {
      return this.parse(this.storage.getItem(PREFIX + this.key));
    } catch {
      return [];
    }
  }

  private write(versions: Snapshot[]): boolean {
    try {
      this.storage.setItem(PREFIX + this.key, JSON.stringify(versions));
      return true;
    } catch {
      // storage full: keep the newest half and try once more
      try {
        this.storage.setItem(PREFIX + this.key, JSON.stringify(versions.slice(Math.ceil(versions.length / 2))));
        return true;
      } catch {
        return false;
      }
    }
  }
}
