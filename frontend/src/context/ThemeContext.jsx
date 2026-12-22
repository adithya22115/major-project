import React, { useEffect, useState } from 'react';
import { ThemeContext } from './themeContextValue';

const darkScheme = window.matchMedia('(prefers-color-scheme: dark)');

export const ThemeProvider = ({ children }) => {
  const [theme, setThemeState] = useState(() => localStorage.getItem('medicycle-theme') || 'light');
  const [systemDark, setSystemDark] = useState(darkScheme.matches);
  const isDark = theme === 'system' ? systemDark : theme === 'dark';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  useEffect(() => {
    const sync = event => setSystemDark(event.matches);
    darkScheme.addEventListener('change', sync);
    return () => darkScheme.removeEventListener('change', sync);
  }, []);

  const setTheme = (value) => {
    localStorage.setItem('medicycle-theme', value);
    setThemeState(value);
  };

  return (
    <ThemeContext.Provider value={{ theme, isDark, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};
