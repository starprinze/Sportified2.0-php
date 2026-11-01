import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider, useTheme } from "./useTheme";

let systemDark = false;
let listeners: Array<(e: { matches: boolean }) => void> = [];
const mq = () => ({
  get matches() { return systemDark; },
  addEventListener: (_: string, cb: (e: { matches: boolean }) => void) => listeners.push(cb),
  removeEventListener: (_: string, cb: (e: { matches: boolean }) => void) => { listeners = listeners.filter((l) => l !== cb); },
});

function Probe() {
  const { preference, theme, setPreference, toggleTheme } = useTheme();
  return (
    <div>
      <span data-testid="pref">{preference}</span>
      <span data-testid="theme">{theme}</span>
      <button onClick={() => setPreference("light")}>light</button>
      <button onClick={() => setPreference("system")}>system</button>
      <button onClick={toggleTheme}>toggle</button>
    </div>
  );
}
const mount = () => render(<ThemeProvider><Probe /></ThemeProvider>);
const root = () => document.documentElement;

beforeEach(() => {
  systemDark = false; listeners = []; localStorage.clear(); root().className = "";
  vi.stubGlobal("matchMedia", vi.fn(mq));
  window.matchMedia = vi.fn(mq) as unknown as typeof window.matchMedia;
  const meta = document.createElement("meta"); meta.name = "theme-color"; meta.content = "#000"; document.head.appendChild(meta);
});
afterEach(() => { cleanup(); document.head.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove()); vi.unstubAllGlobals(); });

describe("ThemeProvider", () => {
  it("defaults to System and applies the device theme without writing storage", () => {
    systemDark = true; mount();
    expect(screen.getByTestId("pref")).toHaveTextContent("system");
    expect(root().classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("sportified-theme")).toBeNull();
  });
  it("follows the device live while on System", () => {
    mount(); expect(root().classList.contains("light")).toBe(true);
    act(() => { systemDark = true; listeners.forEach((l) => l({ matches: true })); });
    expect(screen.getByTestId("theme")).toHaveTextContent("dark");
    expect(root().classList.contains("dark")).toBe(true);
    expect(root().classList.contains("light")).toBe(false);
  });
  it("an explicit choice overrides the device and is remembered", () => {
    systemDark = true; mount();
    fireEvent.click(screen.getByText("light"));
    expect(root().classList.contains("light")).toBe(true);
    expect(localStorage.getItem("sportified-theme")).toBe("light");
    expect(root().style.colorScheme).toBe("light");
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute("content")).toBe("#E8EAF0");
  });
  it("restores the saved preference on a new session, including legacy light/dark values", () => {
    localStorage.setItem("sportified-theme", "dark"); mount();
    expect(screen.getByTestId("pref")).toHaveTextContent("dark");
    expect(root().classList.contains("dark")).toBe(true);
  });
  it("ignores corrupt stored values", () => {
    localStorage.setItem("sportified-theme", "neon"); mount();
    expect(screen.getByTestId("pref")).toHaveTextContent("system");
  });
  it("keeps the existing toggleTheme() contract for current consumers", () => {
    mount(); fireEvent.click(screen.getByText("toggle"));
    expect(screen.getByTestId("theme")).toHaveTextContent("dark");
    expect(localStorage.getItem("sportified-theme")).toBe("dark");
    fireEvent.click(screen.getByText("toggle"));
    expect(screen.getByTestId("theme")).toHaveTextContent("light");
  });
});
