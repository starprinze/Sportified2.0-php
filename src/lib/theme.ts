// Pure theme logic (no React) so it can be unit-tested and mirrored by the
// inline script in index.html that prevents a flash of the wrong theme.

export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "sportified-theme";

export function parsePreference(v: unknown): ThemePreference {
  return v === "light" || v === "dark" || v === "system" ? v : "system";
}

export function resolveTheme(pref: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  if (pref === "system") return systemPrefersDark ? "dark" : "light";
  return pref;
}

/** Reads the saved preference. Missing, unreadable or invalid values fall back to System. */
export function readStoredPreference(storage?: Pick<Storage, "getItem">): ThemePreference {
  try {
    const s = storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
    return parsePreference(s?.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system";
  }
}

export function writeStoredPreference(pref: ThemePreference, storage?: Pick<Storage, "setItem">): void {
  try {
    const s = storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
    s?.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    /* private mode / storage disabled: preference simply isn't remembered */
  }
}

/** Browser chrome colour (mobile address bar) per resolved theme. */
export const THEME_COLOR: Record<ResolvedTheme, string> = { light: "#E8EAF0", dark: "#191326" };
