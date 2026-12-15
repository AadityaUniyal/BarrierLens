"use client";

import { useEffect, useId, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "./cn";
import { resolveTheme, THEME_STORAGE_KEY, type ThemePreference } from "./theme-script";

const options: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
];

function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") return stored;
  } catch {
    // Storage can be blocked; fall back to the system preference.
  }
  return "system";
}

/** Light / dark / system switch, built from native radio buttons so it is keyboard-operable for free. */
export function ThemeToggle({ className }: { className?: string }) {
  const name = useId();
  const [preference, setPreference] = useState<ThemePreference | null>(null);

  useEffect(() => {
    setPreference(readPreference());
  }, []);

  useEffect(() => {
    if (!preference) return;
    document.documentElement.dataset.theme = resolveTheme(preference);
    if (preference !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => (document.documentElement.dataset.theme = resolveTheme("system"));
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [preference]);

  const choose = (value: ThemePreference) => {
    setPreference(value);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, value);
    } catch {
      // Preference still applies for this page view.
    }
  };

  return (
    <fieldset className={cn("m-0 inline-flex min-w-0 rounded-md border border-border bg-surface-sunken p-0.5", className)}>
      <legend className="sr-only">Colour theme</legend>
      {options.map(({ value, label, Icon }) => (
        <label
          key={value}
          className={cn(
            "relative inline-flex min-h-9 min-w-9 flex-1 cursor-pointer items-center justify-center gap-1 rounded-sm px-2 text-xs font-semibold text-fg-muted",
            "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-focus",
            preference === value && "bg-surface text-fg shadow-sm",
          )}
        >
          <input
            type="radio"
            name={name}
            value={value}
            checked={preference === value}
            onChange={() => choose(value)}
            className="sr-only"
          />
          <Icon className="size-3.5" aria-hidden="true" />
          <span className="max-sm:sr-only">{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
