'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
export type ThemePreference = 'light' | 'dark' | 'system';

const ThemeContext = createContext<{
  theme: Theme;
  preference: ThemePreference;
  setThemePreference: (pref: ThemePreference) => void;
  toggleTheme: () => void;
}>({
  theme: 'light',
  preference: 'light',
  setThemePreference: () => {},
  toggleTheme: () => {},
});

function resolveTheme(pref: ThemePreference): Theme {
  if (pref === 'light' || pref === 'dark') return pref;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function applyDomTheme(resolved: Theme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', resolved);
  root.classList.toggle('dark', resolved === 'dark');
  root.style.colorScheme = resolved;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>('light');
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    let saved: ThemePreference | null = null;
    try {
      saved = localStorage.getItem('echo_theme') as ThemePreference | null;
    } catch {
      saved = null;
    }
    const initialPref: ThemePreference =
      saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'light';
    setPreference(initialPref);
    const resolved = resolveTheme(initialPref);
    setTheme(resolved);
    applyDomTheme(resolved);

    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onChange = () => {
      let current: ThemePreference = 'light';
      try {
        current = (localStorage.getItem('echo_theme') as ThemePreference | null) || 'light';
      } catch {
        current = 'light';
      }
      if (current === 'system') {
        const next = resolveTheme('system');
        setTheme(next);
        applyDomTheme(next);
      }
    };
    mq?.addEventListener?.('change', onChange);
    return () => mq?.removeEventListener?.('change', onChange);
  }, []);

  const setThemePreference = useCallback((pref: ThemePreference) => {
    setPreference(pref);
    try {
      localStorage.setItem('echo_theme', pref);
    } catch {
      // ignore storage errors
    }
    const resolved = resolveTheme(pref);
    setTheme(resolved);
    applyDomTheme(resolved);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === 'light' ? 'dark' : 'light';
      setPreference(next);
      try {
        localStorage.setItem('echo_theme', next);
      } catch {
        // ignore storage errors
      }
      applyDomTheme(next);
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, preference, setThemePreference, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
