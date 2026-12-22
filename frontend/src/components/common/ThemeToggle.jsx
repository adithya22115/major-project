import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';

export default function ThemeToggle() {
  const { isDark, setTheme } = useTheme();

  return (
    <button
      type="button"
      role="switch"
      aria-label="Dark mode"
      aria-checked={isDark}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      className="inline-flex min-h-10 shrink-0 items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
    >
      <span className="relative flex h-8 w-[60px] items-center justify-between rounded-full border border-theme bg-slate-100 px-2 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
        <span className={`absolute left-0.5 size-6 rounded-full bg-white shadow-sm motion-safe:transition-transform dark:bg-emerald-600 ${isDark ? 'translate-x-7' : ''}`} />
        <Sun size={16} aria-hidden="true" className="relative text-amber-600 dark:text-slate-400" />
        <Moon size={16} aria-hidden="true" className="relative dark:text-white" />
      </span>
    </button>
  );
}
