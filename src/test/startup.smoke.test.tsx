import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { waitFor } from "@testing-library/react";

// Boots the REAL entry point (main.tsx) the way a browser does and checks the page
// isn't blank. The network is blocked, so this also proves the app survives
// unreachable backends instead of crashing.
const boot = async (path: string) => {
  vi.resetModules();
  window.history.pushState({}, "", path);
  document.body.innerHTML = '<div id="root"></div>';
  await import("../main");
};
const thrown: unknown[] = [];
const onError = (e: ErrorEvent) => thrown.push(e.error ?? e.message);
const onRejection = (e: PromiseRejectionEvent) => thrown.push(e.reason);

beforeEach(() => {
  thrown.length = 0;
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
});
afterEach(() => {
  window.removeEventListener("error", onError);
  window.removeEventListener("unhandledrejection", onRejection);
  vi.unstubAllGlobals();
});

describe("app boots (real main.tsx) and is never blank", () => {
  it.each([
    ["/", /Run\.\s*Compete\./],
    ["/events", /Tournaments/],
    ["/about", /Every sport\./],
    ["/login", /Sign in|Welcome|Create account/i],
    ["/admin/login", /Sign in|Admin|Welcome/i],
    ["/no-such-page", /Page not found/i],
  ])("%s", { timeout: 20000 }, async (path, expected) => {
    await boot(path);
    const root = document.getElementById("root")!;
    await waitFor(() => expect(root.textContent ?? "").toMatch(expected), { timeout: 8000 });
    expect(root.children.length).toBeGreaterThan(0);
    expect(thrown.filter((e) => String((e as Error)?.message ?? e).match(/is not defined|Cannot read|must be used within|is not a function|Invalid hook|cannot add|after `subscribe/i))).toEqual([]);
  });
});
