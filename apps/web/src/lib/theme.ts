export type ThemeMode = 'dark' | 'light' | 'sea';

const THEME_STORAGE_KEY = 'codequest_theme_v6';

export function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === 'light' || saved === 'sea' || saved === 'dark') {
    return saved;
  }
  return 'dark';
}

export function applyTheme(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.body.classList.remove('light', 'sea');
  if (theme === 'light') {
    document.body.classList.add('light');
  } else if (theme === 'sea') {
    document.body.classList.add('sea');
  }
  window.localStorage.setItem(THEME_STORAGE_KEY, theme);
}
