import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, THEME_KEY } from './theme';

const mockDarkOS = (dark: boolean) =>
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: dark && q.includes('dark') }));

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.classList.remove('dark');
  localStorage.clear();
});

describe('applyTheme', () => {
  it('forces dark and light regardless of OS', () => {
    mockDarkOS(false);
    applyTheme('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    mockDarkOS(true);
    applyTheme('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('follows OS for system and persists choice for pre-paint', () => {
    mockDarkOS(true);
    applyTheme('system');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem(THEME_KEY)).toBe('system');
  });
});
