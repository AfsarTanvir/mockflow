'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
} from 'react';
import { flushSync } from 'react-dom';
import { COLOR_SCHEME, DEFAULT_THEME as DEFAULT, THEME_STORAGE_KEY } from '@/lib/theme';

export type Theme = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const DARK_QUERY = '(prefers-color-scheme: dark)';
const THEMES: readonly Theme[] = ['light', 'dark', 'system'];
const DEFAULT_THEME: Theme = DEFAULT;

function resolve(theme: Theme): ResolvedTheme {
  if (theme !== 'system') return theme;
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

/** Sets the <html> class. Nothing to do on first load: the inline script already has. */
function applyTheme(resolved: ResolvedTheme): void {
  const root = document.documentElement;
  if (root.classList.contains('dark') === (resolved === 'dark')) return;
  root.classList.add('theme-switching');
  root.classList.toggle('dark', resolved === 'dark');
  root.style.colorScheme = COLOR_SCHEME[resolved];
  // Settle the new colours while nothing can animate, then allow it again.
  void root.offsetHeight;
  root.classList.remove('theme-switching');
}

/**
 * Runs `update` (which changes the theme) as one fade of the whole page. Without support for
 * that, or with reduced motion, it changes at once.
 */
function withFade(update: () => void): void {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !document.startViewTransition) {
    update();
    return;
  }
  // Rejected when the next switch comes before this one is ready; that one takes over.
  document.startViewTransition(update).ready.catch(() => {});
}

// The stored preference, read through useSyncExternalStore. Storage can be
// unavailable (blocked, private mode): that just means the default theme.
const themeListeners = new Set<() => void>();
// Last choice made in this tab, used when storage can't be read.
let chosenTheme: Theme | null = null;

function readStoredTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY) as Theme | null;
    if (stored && THEMES.includes(stored)) return stored;
  } catch {
    /* storage unavailable */
  }
  return chosenTheme ?? DEFAULT_THEME;
}

function subscribeTheme(listener: () => void) {
  themeListeners.add(listener);
  // Another tab changed the theme.
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_STORAGE_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    themeListeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

function subscribeSystem(listener: () => void) {
  const media = window.matchMedia(DARK_QUERY);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

/**
 * Lightweight theme provider (no external dep). The initial class is set by a
 * blocking inline script in the root layout to avoid a flash; this provider
 * keeps React in sync and reacts to user, other-tab and system changes.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // The server can't know the stored choice or the OS appearance, so it renders
  // the defaults; the inline script has already set the right class.
  const theme = useSyncExternalStore(subscribeTheme, readStoredTheme, () => DEFAULT_THEME);
  const systemDark = useSyncExternalStore(
    subscribeSystem,
    () => window.matchMedia(DARK_QUERY).matches,
    () => false
  );
  const resolvedTheme: ResolvedTheme = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;

  // Keep the <html> class in step (the DOM is the external system here). It
  // reads the live values rather than resolvedTheme: on the hydration render
  // that still holds the server defaults and would undo the inline script.
  const mounted = useRef(false);
  useEffect(() => {
    const apply = () => applyTheme(resolve(readStoredTheme()));
    const dark = resolve(readStoredTheme()) === 'dark';
    // After a click it is done already (setTheme); this is for the OS and other tabs.
    if (mounted.current && dark !== document.documentElement.classList.contains('dark')) {
      withFade(apply);
    } else {
      apply();
    }
    mounted.current = true;
  }, [theme, systemDark]);

  const setTheme = useCallback((next: Theme) => {
    const before = readStoredTheme();
    chosenTheme = next;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /* storage unavailable: the choice lasts until reload */
    }
    const show = () => {
      applyTheme(resolve(next));
      // The switch's own icon and the code editor change in the same picture.
      flushSync(() => themeListeners.forEach((listener) => listener()));
    };
    if (resolve(next) === resolve(before)) show();
    else withFade(show);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
  return ctx;
}
