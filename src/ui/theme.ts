/**
 * Light / dark chrome. Tokens are CSS variables on <html>; `dark.css` restyles the chrome with them
 * under [data-theme='dark']. Page paper keeps its own colours in both modes.
 */
import { setDeskColor } from '../ink/desk';

export type Appearance = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

export const TOKENS: Record<Theme, Record<string, string>> = {
  light: {
    '--desk': '#e9e6e1', '--ink': '#1d1d1f', '--hairline': 'rgba(29, 29, 31, 0.1)',
    '--glass': 'rgba(255, 255, 255, 0.85)', '--panel': '#fbfaf8', '--pop': 'rgba(255, 255, 255, 0.96)',
    '--muted': 'rgba(29, 29, 31, 0.6)', '--faint': 'rgba(29, 29, 31, 0.38)', '--hover': 'rgba(29, 29, 31, 0.06)',
    '--field': '#ffffff', '--on-ink': '#ffffff', '--accent': '#1f5fbf', '--danger': '#c62828',
    '--shadow': 'rgba(40, 30, 20, 0.14)', '--icon-fill': '#ffffff', '--backdrop': 'rgba(30, 25, 20, 0.22)',
  },
  dark: {
    '--desk': '#1e1d1b', '--ink': '#ecebe7', '--hairline': 'rgba(255, 255, 255, 0.13)',
    '--glass': 'rgba(46, 44, 41, 0.88)', '--panel': '#2a2826', '--pop': 'rgba(50, 48, 45, 0.98)',
    '--muted': 'rgba(236, 235, 231, 0.7)', '--faint': 'rgba(236, 235, 231, 0.45)', '--hover': 'rgba(255, 255, 255, 0.08)',
    '--field': '#1b1a18', '--on-ink': '#1d1d1f', '--accent': '#7aa7ff', '--danger': '#ff7b72',
    '--shadow': 'rgba(0, 0, 0, 0.45)', '--icon-fill': '#2e2c29', '--backdrop': 'rgba(0, 0, 0, 0.45)',
  },
};

export const resolveTheme = (a: Appearance, systemDark: boolean): Theme => (a === 'system' ? (systemDark ? 'dark' : 'light') : a);

const media = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null);

export function applyTheme(a: Appearance): Theme {
  const theme = resolveTheme(a, !!media()?.matches);
  const root = document.documentElement;
  root.dataset.theme = theme;
  for (const [k, v] of Object.entries(TOKENS[theme])) root.style.setProperty(k, v);
  root.style.colorScheme = theme;
  setDeskColor(TOKENS[theme]['--desk']);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', TOKENS[theme]['--desk']);
  return theme;
}

/** Calls `fn` when the system appearance changes. */
export function onSystemTheme(fn: () => void): () => void {
  const m = media();
  if (!m) return () => undefined;
  m.addEventListener('change', fn);
  return () => m.removeEventListener('change', fn);
}
