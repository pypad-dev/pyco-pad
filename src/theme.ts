// The theme (dark, light or high contrast: the Settings select), kept in this browser. The class goes on the page as well as the body, so the corners and edges outside
// the body take the theme's background too; the page that frames the pad is told that background (docs/PROTOCOL.md) so the frame behind the rounded corners matches.
import { MSG, postToPage } from './protocol';

export const THEME_KEY = 'py_ide_theme';

function applyTheme(select: HTMLSelectElement, theme: string) {
  for (const el of [document.documentElement, document.body]) {
    el.classList.remove('theme-light', 'theme-hc');
    if (theme === 'light') el.classList.add('theme-light');
    else if (theme === 'hc') el.classList.add('theme-hc');
  }
  select.value = theme;
  if (window.parent !== window) {
    const background = getComputedStyle(document.body).backgroundColor;
    postToPage({ type: MSG.PYCOPAD_THEME, payload: { background } });
  }
}

export function setupTheme(select: HTMLSelectElement) {
  let saved = 'dark';
  try {
    saved = localStorage.getItem(THEME_KEY) || 'dark';
  } catch (e) {
    console.warn('Cannot read theme from localStorage:', e);
  }
  applyTheme(select, saved);
  select.addEventListener('change', () => {
    applyTheme(select, select.value);
    try {
      localStorage.setItem(THEME_KEY, select.value);
    } catch (e) {
      console.warn('Cannot save theme to localStorage:', e);
    }
  });
}
