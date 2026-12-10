'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
export type ThemePreference = 'light' | 'dark' | 'system';

const ThemeContext = createContext<{
  theme: Theme;
  preference: ThemePreference;
  setThemePreference: (pref: ThemePreference) => void;
  toggleTheme: () => void;
}>({
  theme: 'light',
  preference: 'system',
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

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>('system');
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    const saved = localStorage.getItem('echo_theme') as ThemePreference | null;
    const initialPref: ThemePreference =
      saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system';
    setPreference(initialPref);
    const resolved = resolveTheme(initialPref);
    setTheme(resolved);
    document.documentElement.dataset.theme = resolved;

    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onChange = () => {
      const current = (localStorage.getItem('echo_theme') as ThemePreference | null) || 'system';
      if (current === 'system') {
        const next = resolveTheme('system');
        setTheme(next);
        document.documentElement.dataset.theme = next;
      }
    };
    mq?.addEventListener?.('change', onChange);
    return () => mq?.removeEventListener?.('change', onChange);
  }, []);

  function setThemePreference(pref: ThemePreference) {
    setPreference(pref);
    localStorage.setItem('echo_theme', pref);
    const resolved = resolveTheme(pref);
    setTheme(resolved);
    document.documentElement.dataset.theme = resolved;
  }

  function toggleTheme() {
    const next: Theme = theme === 'light' ? 'dark' : 'light';
    setThemePreference(next);
  }

  return (
    <ThemeContext.Provider value={{ theme, preference, setThemePreference, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
