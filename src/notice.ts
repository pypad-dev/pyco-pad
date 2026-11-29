let timer: ReturnType<typeof setTimeout> | undefined;

/** Says something in the line under the toolbar (the edit menu's and the saved versions' messages), and clears it after a few seconds. */
export function showNotice(text: string, ms = 4000): void {
  const notice = document.getElementById('edit-notice');
  if (!notice) return;
  const words = document.getElementById('edit-notice-text');
  if (words) words.textContent = text;
  notice.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { notice.hidden = true; }, ms);
}

// Every message can be dismissed with its x, without waiting for the timer.
export function setupNoticeClose(): void {
  document.getElementById('edit-notice-close')?.addEventListener('click', () => {
    clearTimeout(timer);
    const notice = document.getElementById('edit-notice');
    if (notice) notice.hidden = true;
  });
}
