"use client";

import { Moon, Sun } from "lucide-react";
import { useLayoutEffect, useSyncExternalStore } from "react";

type ThemeWindow = Window & { __plaDark?: boolean };

function subscribe(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => obs.disconnect();
}
const getSnapshot = () => document.documentElement.classList.contains("dark");
const getServerSnapshot = () => false;

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const toggle = () => {
    const next = !dark;
    // Record the choice before changing the class: the guard in the root layout keeps the class
    // equal to `__plaDark`.
    (window as ThemeWindow).__plaDark = next;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("pla-theme", next ? "dark" : "light");
    } catch {
      // Storage unavailable (private mode): the choice lasts for this page view only.
    }
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={dark}
      className="hover:bg-band inline-flex h-8 w-8 items-center justify-center rounded-md"
    >
      {dark ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
      <span className="sr-only">{dark ? "Switch to light theme" : "Switch to dark theme"}</span>
    </button>
  );
}

/**
 * Applies the saved theme when the inline script in the root layout did not run. That happens
 * when Next.js falls back to rendering the whole document in the browser (an error shell, as for
 * some not-found responses): scripts React inserts are never executed, so the page would stay
 * light. Renders nothing.
 */
export function ThemeSync() {
  useLayoutEffect(() => {
    const w = window as ThemeWindow;
    if (w.__plaDark === undefined) {
      let dark = false;
      try {
        const saved = localStorage.getItem("pla-theme");
        dark = saved ? saved === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
      } catch {
        // Storage unavailable: follow the system setting only.
        dark = matchMedia("(prefers-color-scheme: dark)").matches;
      }
      w.__plaDark = dark;
    }
    document.documentElement.classList.toggle("dark", w.__plaDark);
  }, []);
  return null;
}
