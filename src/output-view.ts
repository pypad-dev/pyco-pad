// The output panel: what a run printed, the lines that mark how it ended, and a line to type into when the code asks for input. It knows nothing about Python or about how a run is
// going: runner.ts tells it what to show. Text is gathered and put on screen a few times a second, so a program that prints a lot does not make the page do the work each time.

/** The classes of the lines that mark how a run ended, and of a notice about the answer: none of them is part of what the program printed. */
const MARKERS = ['output-success', 'output-error', 'output-stopped', 'output-stale'];

export class OutputView {
  private buffer: string[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private cancelInput: (() => void) | null = null;

  constructor(private el: HTMLElement = document.getElementById('output') as HTMLElement) {}

  clear() {
    this.cancelInput?.();
    this.buffer = [];
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    this.el.innerHTML = '';
  }

  /** What the program printed so far; it is on screen within a moment (or at once with `flush`). */
  write(text: string) {
    this.buffer.push(text);
    if (!this.timer) this.timer = setTimeout(() => { this.timer = null; this.flush(); }, 50);
  }

  flush() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (this.buffer.length === 0) return;
    const span = document.createElement('span');
    span.innerText = this.buffer.join('');
    this.el.appendChild(span);
    this.buffer = [];
    this.scrollToEnd();
  }

  /** A line that marks how the run ended, after what it printed. It is a block of its own (style.css), so it starts a new line without the text beginning with a newline. */
  marker(kind: 'success' | 'error' | 'stopped', text: string) {
    this.flush();
    const span = document.createElement('span');
    span.className = 'output-' + kind;
    span.innerText = text;
    this.el.appendChild(span);
    this.scrollToEnd();
  }

  /** What the person typed when the code asked: the question stays in the output, with the answer after it. Rejects if the output is cleared or `cancel` is called first. */
  readLine(prompt: string): Promise<string> {
    this.flush();
    return new Promise<string>((resolve, reject) => {
      const line = document.createElement('span');
      line.className = 'output-input-line';
      line.append(document.createTextNode(prompt));
      const field = document.createElement('input');
      field.type = 'text';
      field.className = 'output-input';
      field.setAttribute('aria-label', prompt.trim() || 'Input for the program');
      field.autocomplete = 'off';
      field.spellcheck = false;
      line.append(field);
      this.el.appendChild(line);
      this.scrollToEnd();
      field.focus();
      const finish = (text: string | null) => {
        this.cancelInput = null;
        field.remove();
        if (text !== null) line.append(document.createTextNode(text + '\n'));
        text === null ? reject(new Error('KeyboardInterrupt')) : resolve(text);
      };
      this.cancelInput = () => finish(null);
      field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); finish(field.value); } });
    });
  }

  /** Ends a question that is waiting for an answer (the run was stopped). */
  cancel() {
    this.cancelInput?.();
  }

  scrollToEnd() {
    this.el.scrollTop = this.el.scrollHeight;
  }

  /** The output panel's text, without the lines of these classes. */
  text(skip: string[]): string {
    let out = '';
    for (const el of Array.from(this.el.children)) {
      if (skip.some((c) => el.classList.contains(c))) continue;
      // a marker is a line of its own: after text that did not end with a newline, as text, it needs one
      if (MARKERS.some((c) => el.classList.contains(c)) && out && !out.endsWith('\n')) out += '\n';
      out += el.textContent || '';
    }
    return out.trim();
  }

  /** The program's own text as the student saw it: no marker line, no notice. Empty if nothing has run. */
  savedOutput(): string {
    return this.text(['output-success', 'output-stopped', 'output-stale']);
  }

  /** Everything but the markers, for telling the page how a run ended: the errors are given on their own, apart from the text. */
  printedText(): string {
    return this.text(MARKERS);
  }

  /** Puts earlier output back, as when the student returns to the question. */
  showSaved(text: string) {
    this.clear();
    if (!text) return;
    const span = document.createElement('span');
    span.textContent = text;
    this.el.appendChild(span);
  }
}
