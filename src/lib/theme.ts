export type Theme = 'system' | 'light' | 'dark';

// Mirrored to localStorage so the pre-paint script in index.html can read it synchronously (Dexie is async).
export const THEME_KEY = 'skilldb-theme';

export function applyTheme(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  localStorage.setItem(THEME_KEY, theme);
}
