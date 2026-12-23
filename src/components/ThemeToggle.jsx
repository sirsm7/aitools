import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export const THEME_STORAGE_KEY = "aitools_theme";

function readIsDark() {
  if (typeof document !== "undefined" && document.documentElement.classList.contains("dark")) {
    return true;
  }
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark";
    }
  } catch {
    return false;
  }
  return false;
}

export function ThemeToggle() {
  const [isDark, setIsDark] = useState(readIsDark);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", isDark);
    }
  }, [isDark]);

  const handleToggle = () => {
    const next = !isDark;
    setIsDark(next);
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
      }
    } catch {
      return;
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={isDark}
      aria-label={isDark ? "Aktifkan mod cerah" : "Aktifkan mod gelap"}
      title={isDark ? "Tukar ke mod cerah" : "Tukar ke mod gelap"}
      className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 dark:focus-visible:ring-offset-slate-900"
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-slate-600" aria-hidden="true" />
      )}
      <span className="hidden sm:inline">{isDark ? "Mod Cerah" : "Mod Gelap"}</span>
    </button>
  );
}

export default ThemeToggle;