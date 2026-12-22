"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const isDark = () =>
  typeof document !== "undefined" &&
  document.documentElement.classList.contains("dark");

const Theme = () => {
  // The inline <head> script applies the saved theme before first paint, so
  // read it rather than writing it back — writing on mount is what used to
  // race the initial read and silently drop the saved choice.
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    setTheme(isDark() ? "dark" : "light");
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem("hs_theme", next);
    } catch {
      /* storage unavailable: the session still toggles */
    }
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
      className="rounded-[2px] border-2 border-ink bg-accent p-2 text-on-accent transition-colors hover:bg-accent-strong hover:border-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
    >
      {theme === "light" ? (
        <Moon className="h-5 w-5" aria-hidden="true" />
      ) : (
        <Sun className="h-5 w-5" aria-hidden="true" />
      )}
    </button>
  );
};

export default Theme;
