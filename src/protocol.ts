// The messages between the pad and the page that frames it, and the numbers both sides agree on (docs/PROTOCOL.md). Every message is { type, payload }. The pad and the scripts a
// question page loads (src/host/, built into public/) both import this file, so a message or a number is written down once; tests/protocol.test.ts keeps it that way.

/** The name of every message. */
export const MSG = {
  // the page to the pad (from the lms-widget-manager, and the quiz script)
  LOAD_CONTENT: 'LOAD_CONTENT',
  SYNC_ACK: 'SYNC_ACK',
  INSERT_CONTENT: 'INSERT_CONTENT',
  ERROR_LOCKDOWN: 'ERROR_LOCKDOWN',
  PYCOPAD_CONTEXT: 'PYCOPAD_CONTEXT',
  // the pad to the page
  REQUEST_CONTENT: 'REQUEST_CONTENT',
  SYNC_CONTENT: 'SYNC_CONTENT',
  SYNC_HEIGHT: 'SYNC_HEIGHT',
  PYCOPAD_OUTPUT: 'PYCOPAD_OUTPUT',
  PYCOPAD_CONTEXT_REQUEST: 'PYCOPAD_CONTEXT_REQUEST',
  PYCOPAD_THEME: 'PYCOPAD_THEME',
  // the setup page to the page that frames it
  PYCOPAD_SETUP: 'PYCOPAD_SETUP',
} as const;

export interface IWidgetConfig {
  isReadOnly: boolean;
  runMode: 'attempt' | 'edit' | 'grade' | 'review';
  defaultCellType?: string;
  disableInsertAll?: boolean;
  [key: string]: unknown;
}

// --- The page to the pad ---

export interface LoadContentMessage {
  type: typeof MSG.LOAD_CONTENT;
  payload: { content?: string; config?: IWidgetConfig };
}
export interface SyncAckMessage {
  type: typeof MSG.SYNC_ACK;
  msgId?: string;
  payload?: any;
}
export interface InsertContentMessage {
  type: typeof MSG.INSERT_CONTENT;
  payload: { content: string };
}
export interface ErrorLockdownMessage {
  type: typeof MSG.ERROR_LOCKDOWN;
  payload?: any;
}
/** The answer to PYCOPAD_CONTEXT_REQUEST: the name of the answer box (such as q123:1_answer), which holds the attempt and the question. */
export interface ContextMessage {
  type: typeof MSG.PYCOPAD_CONTEXT;
  payload: { key: string };
}

export type HostMessage = LoadContentMessage | SyncAckMessage | InsertContentMessage | ErrorLockdownMessage;

// --- The pad to the page ---

export interface RequestContentMessage { type: typeof MSG.REQUEST_CONTENT }
export interface SyncContentMessage {
  type: typeof MSG.SYNC_CONTENT;
  msgId: string;
  payload: { content: string; msgId: string };
}
/** How tall the pad wants its frame (docs/PROTOCOL.md, "Frame height"). */
export interface SyncHeightMessage {
  type: typeof MSG.SYNC_HEIGHT;
  payload: { height: number };
}
/** How a run ended, when the page asked for it (`shareOutput=true`). */
export interface OutputPayload {
  /** What the program printed. */
  text: string;
  /** The error's text, or null if the code ran to the end. */
  error: string | null;
}
export interface OutputMessage { type: typeof MSG.PYCOPAD_OUTPUT; payload: OutputPayload }
export interface ContextRequestMessage { type: typeof MSG.PYCOPAD_CONTEXT_REQUEST }
/** The background colour of the pad's theme, for the frame behind its rounded corners. */
export interface ThemeMessage {
  type: typeof MSG.PYCOPAD_THEME;
  payload: { background: string };
}

/** How the setup page's checks came out, told to the page that holds it when they have all run (docs/SETUP-CHECK.md). */
export interface SetupPayload {
  ok: boolean;
  checks: { id: string; ok: boolean; detail: string }[];
}
export interface SetupMessage { type: typeof MSG.PYCOPAD_SETUP; payload: SetupPayload }

export type PadMessage = RequestContentMessage | SyncContentMessage | SyncHeightMessage | OutputMessage | ContextRequestMessage | ThemeMessage | SetupMessage;

/** Sends a message to the page that frames the pad (or to another window, for a test). The only place a pad message is posted, so a message that is not in `PadMessage` does not compile. */
export function postToPage(message: PadMessage, target: Window = window.parent): void {
  target.postMessage(message, '*');
}

// --- Numbers both sides use ---

/** The frame height before the pad has reported, and the least one is given (docs/PROTOCOL.md, "Frame height"). The page's copy is `window.PYCOPAD_SIZING` in public/pycopad-mdl-quiz.js. */
export const SIZING = {
  /** The least height a frame is given, and the least a report may ask for. */
  least: 180,
  /** The height for a pad that was asked for no rows. */
  fallback: 400,
  /** The pad's own chrome (the toolbar and the padding around the code), with a buffer, in pixels. */
  chrome: 75,
  /** Line height as a multiple of the font size. */
  lineRatio: 1.5,
  /** The font size before the person has changed it, in points, for the height before the pad reports. */
  fontPt: 11,
} as const;
