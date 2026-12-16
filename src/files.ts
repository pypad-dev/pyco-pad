// The parts of opening and saving a .py file that need no page (file-bar.ts does the rest): when the CODE bar is shown, and what counts as a file name and a file we open.

/**
 * Whether the CODE bar (open, save, rename) is on (docs/PROTOCOL.md). A pad that holds an answer box (`sync=true`) never has it: a dropped file would replace the answer.
 * Otherwise `files=true` turns it on, `files=false` turns it off, and with neither it is on for a pad that is the whole page, and off for one in a frame.
 */
export function filesEnabled(options: URLSearchParams, topLevel: boolean): boolean {
  if (options.get('sync') === 'true') return false;
  const files = options.get('files');
  if (files === 'true') return true;
  if (files === 'false') return false;
  return topLevel;
}

export const DEFAULT_NAME = 'untitled.py';
/** A file bigger than this is not opened: it is not a program a student wrote, and the editor would crawl. */
export const MAX_BYTES = 1_000_000;
const MAX_NAME = 100;
const OPENABLE = /\.(py|txt)$/i;

const KEPT = /\.(py|txt)$/i;
const unusable = (typed: string) => typed.replace(/[\u0000-\u001f\\/:*?"<>|]/g, '').trim().replace(/^\.+/, '');

/** What is added to a typed name to make a file name: `.py`, unless it already ends in `.py` or `.txt`, and nothing while there is nothing usable typed. */
export function nameSuffix(typed: string): string {
  const name = unusable(typed);
  return !name || KEPT.test(name) ? '' : '.py';
}

/** The name to give a file from what was typed: no folder, no character a file name cannot have, and `.py` added (nameSuffix). An empty name is `untitled.py`. */
export function cleanName(typed: string): string {
  let name = unusable(typed);
  if (!name) return DEFAULT_NAME;
  name += nameSuffix(name);
  if (name.length > MAX_NAME) {
    const dot = name.lastIndexOf('.');
    name = name.slice(0, MAX_NAME - (name.length - dot)) + name.slice(dot);
  }
  return name;
}

/** Why a file cannot be opened, or '' when it can: only .py and .txt, and not a large one. */
export function refuseFile(name: string, size: number): string {
  if (!OPENABLE.test(name)) return 'Only .py and .txt files can be opened.';
  if (size > MAX_BYTES) return 'That file is too big to open here.';
  return '';
}

/** The text of a file as the editor wants it: no byte order mark, and the line ends as \n. Null for a file that is not text (a NUL character). */
export function textOfFile(raw: string): string | null {
  if (raw.includes('\u0000')) return null;
  return raw.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
}
