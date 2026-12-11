export type AppTheme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'sdm-theme';

export function getAppTheme(): AppTheme {
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  // The photography website looks best dark; the admin workspace starts light.
  return window.location.pathname.startsWith('/admin') ? 'light' : 'dark';
}

export function setAppTheme(theme: AppTheme): void {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_STORAGE_KEY, theme);
  if (window.location.pathname.startsWith('/admin')) {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#13151f' : '#ffffff');
  }
  window.dispatchEvent(new Event('sdm-theme-change'));
}
