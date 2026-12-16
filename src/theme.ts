// The theme (dark, light or high contrast: the Settings select), kept in this browser. The class goes on the page as well as the body, so the corners and edges outside
// the body take the theme's background too; the page that frames the pad is told that background (docs/PROTOCOL.md) so the frame behind the rounded corners matches.
import { MSG, postToPage } from './protocol';
import { THEMES, readAddress } from './address';

export const THEME_KEY = 'py_ide_theme';

/** The theme the pad is showing now: `dark`, `light` or `hc`. */
export const currentTheme = (): string => (document.documentElement.classList.contains('theme-light') ? 'light' : document.documentElement.classList.contains('theme-hc') ? 'hc' : 'dark');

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
  // A link can ask for a theme (`theme=light`): shown for this visit, and kept only if the reader then chooses one themselves.
  const asked = readAddress().options.get('theme') ?? '';
  applyTheme(select, (THEMES as readonly string[]).includes(asked) ? asked : saved);
  select.addEventListener('change', () => {
    applyTheme(select, select.value);
    try {
      localStorage.setItem(THEME_KEY, select.value);
    } catch (e) {
      console.warn('Cannot save theme to localStorage:', e);
    }
  });
}
