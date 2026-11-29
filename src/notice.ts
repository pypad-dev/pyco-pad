let timer: ReturnType<typeof setTimeout> | undefined;

/** Says something in the line under the toolbar (the edit menu's and the saved versions' messages), and clears it after a few seconds. */
export function showNotice(text: string, ms = 4000): void {
  const notice = document.getElementById('edit-notice');
  if (!notice) return;
  notice.textContent = text;
  notice.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { notice.hidden = true; }, ms);
}
