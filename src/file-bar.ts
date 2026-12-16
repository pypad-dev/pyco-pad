import type { CodeEditor } from './code-editor';
import type { FileActions } from './edit-menu';
import { makeDialog } from './dialog';
import { cleanName, DEFAULT_NAME, MAX_BYTES, nameSuffix, refuseFile, textOfFile } from './files';
import { readAddress } from './address';
import { showNotice } from './notice';
import { platformOf, shortcutLabel } from './shortcuts';

// The CODE bar above the editor (docs/PROTOCOL.md, `files`): a name for the file (a quiet "untitled" until one is given) and a download button. The code lives in the browser,
// so there is no saved or unsaved: Download makes a copy as a file (the first time, with no name given, it asks for one, and keeps it), and Open (the menu, Ctrl+O, or a file dropped on the page) puts a
// .py or .txt file in the editor. Opening or New over code that has changed since it was opened or downloaded asks first. Nothing here runs where the bar is off (files.ts),
// so a Moodle answer box cannot be replaced. A link can also start the file: `name=` gives it a name, and `src=` a web address to fetch the code from (docs/PROTOCOL.md).

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** What the hamburger menu's file items do, and the name the file has now (null until it has one: Share puts it in the link). */
export type FileBar = FileActions & { name: () => string | null };

/** Switches the CODE bar on. Null when the bar is off. */
export function setupFileBar(editor: Pick<CodeEditor, 'getValue' | 'setValue' | 'isReadOnly'>, enabled: boolean, resetOutput: () => void = () => {}): FileBar | null {
  if (!enabled) return null;
  const platform = platformOf();

  const bar = $('code-bar');
  const nameButton = $<HTMLButtonElement>('file-name');
  const nameText = $('file-name-text');
  const downloadButton = $('btn-download');
  const overlay = $('drop-overlay');
  const input = $<HTMLInputElement>('file-input');
  const pageTitle = document.title;

  let name: string | null = null; // null: no name given (untitled is shown, and untitled.py is what a download is called)
  let synced = ''; // the code as it was when last opened or downloaded: what Open and New may replace without asking

  const fileName = () => name ?? DEFAULT_NAME;
  const render = () => {
    nameText.textContent = name ?? DEFAULT_NAME.replace(/\.py$/, '');
    nameButton.classList.toggle('is-placeholder', name === null);
    nameButton.setAttribute('aria-label', name === null ? 'untitled, press to name the file' : `${name}, press to rename`); // (starts with what is shown, as assistive technology needs)
    const what = name === null ? 'Download (asks for a name first)' : `Download ${name}`;
    downloadButton.title = `${what} (${shortcutLabel('save', platform)})`;
    downloadButton.setAttribute('aria-label', what);
    document.title = name ? `${name} - ${pageTitle}` : pageTitle;
  };

  // --- the two dialogs ---
  let returnTo: HTMLElement = document.body;
  let pendingAnswer: ((answer: 'cancel' | 'replace' | 'download') => void) | null = null;
  const confirmBox = $('file-confirm');
  const confirmDialog = makeDialog(confirmBox, () => confirmBox.querySelector<HTMLElement>('[data-answer="download"]')!, () => returnTo, () => answer('cancel'));
  const answer = (value: 'cancel' | 'replace' | 'download') => { const resolve = pendingAnswer; pendingAnswer = null; resolve?.(value); };
  confirmBox.querySelectorAll<HTMLElement>('[data-answer]').forEach((button) =>
    button.addEventListener('click', () => { answer(button.dataset.answer as 'replace' | 'download'); confirmDialog.close(); }));

  let pendingName: ((typed: string | null) => void) | null = null;
  const nameBox = $('file-name-dialog');
  const nameInput = $<HTMLInputElement>('file-name-input');
  const nameDialog = makeDialog(nameBox, () => nameInput, () => returnTo, () => { const resolve = pendingName; pendingName = null; resolve?.(null); });
  $('file-name-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const resolve = pendingName;
    pendingName = null;
    resolve?.(cleanName(nameInput.value));
    nameDialog.close();
  });
  const askName = (initial: string) => new Promise<string | null>((resolve) => {
    pendingName = resolve;
    returnTo = document.activeElement as HTMLElement;
    nameInput.value = initial;
    nameDialog.open();
    nameInput.setSelectionRange(0, initial.lastIndexOf('.') > 0 ? initial.lastIndexOf('.') : initial.length);
  });

  // Reset all asks first (the output goes too, and there is no way back), offering to download the code before it goes.
  let pendingReset: ((answer: 'cancel' | 'reset' | 'download') => void) | null = null;
  const resetBox = $('reset-dialog');
  const resetDialog = makeDialog(resetBox, () => resetBox.querySelector<HTMLElement>('[data-close].btn-sm')!, () => returnTo, () => { const resolve = pendingReset; pendingReset = null; resolve?.('cancel'); });
  resetBox.querySelectorAll<HTMLElement>('[data-answer]').forEach((button) =>
    button.addEventListener('click', () => { const resolve = pendingReset; pendingReset = null; resolve?.(button.dataset.answer as 'reset' | 'download'); resetDialog.close(); }));

  /** Whether the code in the editor may be replaced: it is as it was when last opened or downloaded, or the person says to replace it (or to download it first). */
  async function mayReplace(): Promise<boolean> {
    if (editor.getValue() === synced) return true;
    returnTo = document.activeElement as HTMLElement;
    const chosen = await new Promise<'cancel' | 'replace' | 'download'>((resolve) => { pendingAnswer = resolve; confirmDialog.open(); });
    if (chosen === 'download') return save(); // (false if the name box was cancelled: then nothing is replaced)
    return chosen === 'replace';
  }

  // --- download: always a copy as a file, the same in every browser ---
  function download(as: string = fileName()) {
    const text = editor.getValue();
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = as;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    synced = text;
  }

  /** Download under a name asked for now (it becomes the file's name). False if the box was cancelled. */
  async function downloadAs(): Promise<boolean> {
    const typed = await askName(fileName());
    if (typed === null) return false;
    name = typed;
    render();
    download();
    return true;
  }

  /** Download: under the file's name, or, the first time with no name given, after asking for one (which is then the file's name, in the same colour as any other). */
  const save = (): Promise<boolean> => {
    if (name !== null) { download(); return Promise.resolve(true); }
    return downloadAs();
  };

  // --- open ---
  async function load(file: File) {
    const why = refuseFile(file.name, file.size);
    if (why) { showNotice(why); return; }
    const text = textOfFile(await file.text());
    if (text === null) { showNotice("That doesn't look like a text file."); return; }
    editor.setValue(text);
    synced = text;
    name = file.name;
    render();
  }

  const locked = () => {
    if (editor.isReadOnly) showNotice("The code can't be changed now.");
    return editor.isReadOnly;
  };

  async function open() {
    if (locked() || !(await mayReplace())) return;
    input.value = '';
    input.click(); // (load runs on its change)
  }
  input.addEventListener('change', () => { const file = input.files?.[0]; if (file) void load(file); });

  async function resetAll() {
    if (locked()) return;
    returnTo = document.activeElement as HTMLElement;
    const chosen = await new Promise<'cancel' | 'reset' | 'download'>((resolve) => { pendingReset = resolve; resetDialog.open(); });
    if (chosen === 'cancel') return;
    if (chosen === 'download' && !(await save())) return; // (the name box was cancelled: nothing is reset)
    editor.setValue('');
    synced = '';
    name = null;
    resetOutput();
    render();
  }

  async function newFile() {
    if (locked() || !(await mayReplace())) return;
    editor.setValue('');
    synced = '';
    name = null;
    render();
  }

  // --- the name: pressing it makes it a box, with the .py that will be added shown after what is typed. Enter keeps it, Escape and clicking away leave it. ---
  nameButton.addEventListener('click', () => {
    const field = document.createElement('span');
    field.className = 'file-name-edit';
    const box = document.createElement('input');
    const ghost = document.createElement('span');
    ghost.className = 'file-name-ghost';
    ghost.setAttribute('aria-hidden', 'true');
    box.setAttribute('aria-label', 'File name');
    box.spellcheck = false;
    box.value = name ?? '';
    box.placeholder = 'untitled';
    const refresh = () => { ghost.textContent = nameSuffix(box.value) || (box.value ? '' : '.py'); box.style.width = box.value ? `calc(${box.value.length}ch + 2px)` : `${box.placeholder.length}ch`; }; // (as wide as what is typed, so the .py follows it)
    refresh();
    field.append(box, ghost);
    nameButton.replaceWith(field);
    box.focus();
    box.setSelectionRange(0, box.value.lastIndexOf('.') > 0 ? box.value.lastIndexOf('.') : box.value.length);
    let done = false;
    const finish = (keep: boolean, refocus: boolean) => {
      if (done) return;
      done = true;
      if (keep) name = box.value.trim() ? cleanName(box.value) : null; // (nothing typed: back to untitled)
      field.replaceWith(nameButton);
      render();
      if (refocus) nameButton.focus();
    };
    box.addEventListener('input', refresh);
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true, true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false, true); }
    });
    box.addEventListener('blur', () => finish(true, false));
  });

  // --- the button and the keyboard ---
  downloadButton.addEventListener('click', () => void save());
  document.addEventListener('keydown', (e) => {
    if (!(platform === 'mac' ? e.metaKey : e.ctrlKey) || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 's') { e.preventDefault(); void (e.shiftKey ? downloadAs() : save()); }
    else if (key === 'o' && !e.shiftKey) { e.preventDefault(); void open(); }
  });

  // --- a file dropped on the page. It is taken before the editor sees it: CodeMirror would put the file's text in at the pointer. ---
  const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
  let depth = 0;
  document.addEventListener('dragenter', (e) => { if (hasFiles(e)) { depth++; overlay.hidden = false; } }, true);
  document.addEventListener('dragleave', (e) => { if (hasFiles(e)) { depth = Math.max(0, depth - 1); if (!depth) overlay.hidden = true; } }, true);
  document.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer!.dropEffect = 'copy'; } }, true);
  document.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    depth = 0;
    overlay.hidden = true;
    const files = e.dataTransfer!.files;
    const file = files[0];
    if (!file) return;
    void (async () => {
      const why = refuseFile(file.name, file.size);
      if (why) { showNotice(why); return; }
      if (locked() || !(await mayReplace())) return;
      await load(file);
      if (files.length > 1) showNotice(`Opened ${file.name}. A file is opened one at a time.`);
    })();
  }, true);

  // --- how a link starts the file: `name=` its name, `src=` the web address of its code (unless the link holds the code itself, which Share's links do) ---
  async function loadFromAddress(src: string, asked: string | null) {
    let url: URL;
    let last = '';
    try {
      url = new URL(src);
      if (!/^https?:$/.test(url.protocol)) throw new Error('not a web address');
      last = decodeURIComponent(url.pathname.split('/').pop() ?? '');
    } catch {
      showNotice('That is not a web address for the code.');
      return;
    }
    const label = asked ?? (last || 'the file');
    try {
      // (no cookies and no referrer: this fetches public text, nothing of the reader's)
      const response = await fetch(url.href, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!response.ok) throw new Error(String(response.status));
      const raw = await response.text();
      if (raw.length > MAX_BYTES) { showNotice(`Could not load ${label}: it is too big to open here.`); return; }
      const text = textOfFile(raw);
      if (text === null) { showNotice(`Could not load ${label}: it does not look like a text file.`); return; }
      if (editor.getValue() !== synced) return; // (the reader has started typing: not theirs to replace)
      editor.setValue(text);
      synced = text;
      name = asked ?? (last.trim() ? cleanName(last) : null);
      render();
    } catch {
      showNotice(`Could not load ${label}.`);
    }
  }

  const start = readAddress();
  const askedName = start.options.get('name')?.trim() ? cleanName(start.options.get('name')!) : null;
  if (start.code) synced = editor.getValue(); // (code in the link is where the file starts: the first Open or New does not ask about it)
  name = askedName;
  const src = start.options.get('src');
  if (src && !start.code) void loadFromAddress(src, askedName);

  bar.hidden = false;
  render();
  return { newFile: () => void newFile(), open: () => void open(), save: () => void save(), saveAs: () => void downloadAs(), reset: () => void resetAll(), name: () => name };
}
