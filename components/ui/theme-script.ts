export type ThemePreference = "light" | "dark" | "system";
export const THEME_STORAGE_KEY = "barrierlens-theme";

/**
 * Runs inline in <head> before first paint so the page never flashes the wrong theme.
 * Kept dependency-free and tolerant of blocked storage (private mode, disabled cookies).
 */
export const themeBootstrapScript = `(function(){try{var p=localStorage.getItem('${THEME_STORAGE_KEY}');}catch(e){}
var d=p==='dark'||((!p||p==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);
document.documentElement.dataset.theme=d?'dark':'light';})();`;

export function resolveTheme(preference: ThemePreference): "light" | "dark" {
  if (preference !== "system") return preference;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
