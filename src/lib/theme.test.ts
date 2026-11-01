import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { THEME_COLOR, THEME_STORAGE_KEY, parsePreference, readStoredPreference, resolveTheme, writeStoredPreference } from "./theme";

describe("theme logic", () => {
  it("parses only valid preferences; anything else is System", () => {
    for (const v of ["light", "dark", "system"]) expect(parsePreference(v)).toBe(v);
    for (const v of [null, undefined, "", "auto", "DARK", 3]) expect(parsePreference(v)).toBe("system");
  });
  it("resolves System from the device and honours explicit choices", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
  it("reads/writes the preference, tolerating broken or blocked storage", () => {
    const mem: Record<string, string> = {};
    const store = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => void (mem[k] = v) };
    expect(readStoredPreference(store)).toBe("system");
    writeStoredPreference("dark", store);
    expect(mem[THEME_STORAGE_KEY]).toBe("dark");
    expect(readStoredPreference(store)).toBe("dark");
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(readStoredPreference(broken)).toBe("system");
    expect(() => writeStoredPreference("light", broken)).not.toThrow();
  });
  it("keeps the inline no-flash script in index.html in sync with this module", () => {
    const html = readFileSync(join(process.cwd(), "index.html"), "utf8");
    expect(html).toContain(`"${THEME_STORAGE_KEY}"`);
    expect(html).toContain(THEME_COLOR.dark);
    expect(html).toContain(THEME_COLOR.light);
    expect(html).toContain("prefers-color-scheme: dark");
  });
});
