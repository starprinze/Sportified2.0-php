import fs from "node:fs";
import nodePath from "node:path";
import { fileURLToPath } from "node:url";
const QA_DIR = nodePath.dirname(fileURLToPath(import.meta.url));
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import { HOST, REF, handle, sessionFor } from "./mock.mjs";

const BASE = "http://127.0.0.1:4173";
const suiteName = process.argv[2];
const widths = (process.argv[3] ?? "375,768,1280").split(",").map(Number);
const themes = (process.argv[4] ?? "dark,light").split(",");
const only = process.argv[5]; // optional path filter
const axeSrc = fs.readFileSync(nodePath.join(QA_DIR, "node_modules/axe-core/axe.min.js"), "utf8");

const clickText = (txt, sel = "[role=tab],button,a") => async (page) => {
  await page.evaluate((t, s) => { for (const q of s.split(",")) { const el = [...document.querySelectorAll(q)].find((e) => e.textContent.trim().toLowerCase().includes(t)); if (el) { el.click(); return; } } }, txt.toLowerCase(), sel);
  await new Promise((r) => setTimeout(r, 900));
};
const tab = (txt) => async (page) => {
  for (const h of await page.$$("[role=tab]")) {
    const t = await h.evaluate((e) => e.textContent.trim().toLowerCase());
    if (t.includes(txt)) { await h.evaluate((e) => e.scrollIntoView({ inline: "center" })); await h.click(); break; }
  }
  await new Promise((r) => setTimeout(r, 1500));
};
const PUBLIC = [["home", "/"], ["events", "/events"], ["matches", "/matches"], ["fixtures", "/fixtures"], ["leaderboard", "/leaderboard"], ["gallery", "/gallery"], ["predictions", "/predictions"], ["bracket", "/events/e1"], ["bracket-gallery", "/events/e1", tab("gallery")], ["team", "/teams/t1"], ["about", "/about"], ["login", "/login"]];
const ORG = ["", "/events", "/teams", "/matches", "/live", "/notifications", "/settings", "/leaderboard", "/predictions", "/gallery"].map((s) => ["org" + (s.replace("/", "-") || "-dashboard"), "/organizer" + s]);
const ADMIN = ["", "/organizations", "/users", "/analytics", "/reports", "/settings", "/events", "/notifications"].map((s) => ["sa" + (s.replace("/", "-") || "-dashboard"), "/super-admin" + s]);
const SUITES = {
  public: { persona: null, pages: PUBLIC },
  org: { persona: "u-org", pages: [...ORG, ["org-bracket-gallery", "/events/e1", tab("gallery")], ["org-events-dialog", "/organizer/events", clickText("new event")], ["org-live-dialog", "/organizer/live", clickText("manage")], ["org-teams-edit", "/organizer/teams", async (p) => { await p.evaluate(() => document.querySelector('button[aria-label^="Edit "]')?.click()); await new Promise((r) => setTimeout(r, 700)); }]] },
  admin: { persona: "u-admin", pages: [...ADMIN, ["sa-bracket-gallery", "/events/e1", tab("gallery")], ["sa-users-audit", "/super-admin/users", clickText("audit log")], ["sa-orgs-dialog", "/super-admin/organizations", clickText("new organization")]] },
  newbie: { persona: "u-new", pages: [["newbie-onboarding", "/organizer"]] },
};

const suite = SUITES[suiteName]; const mode = process.argv[6] ?? "ok";
const browser = await puppeteer.launch({ args: [...chromium.args, "--no-sandbox"], executablePath: await chromium.executablePath(), headless: "shell" });
fs.mkdirSync(nodePath.join(QA_DIR, "shots"), { recursive: true });
const results = [];
const blockedHosts = new Set();

for (const [name, path, action] of suite.pages) {
  if (only && !path.includes(only) && !name.includes(only)) continue;
  for (const theme of themes) for (const width of widths) {
    const page = await browser.newPage();
    const errors = [];
    await page.setViewport({ width, height: width < 500 ? 812 : width < 900 ? 1024 : 800, deviceScaleFactor: 1 });
    await page.setBypassServiceWorker(true);
    await page.setRequestInterception(true);
    page.on("request", async (req) => {
      const u = new URL(req.url());
      try {
        if (u.host === HOST) return await handle(req, mode, suite.persona);
        if (u.origin === BASE || u.protocol === "data:" || u.protocol === "blob:") return await req.continue();
        blockedHosts.add(u.host); return await req.abort();
      } catch { /* request already handled */ }
    });
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") { const t = m.text(); if (!/WebSocket|favicon|ERR_FAILED|net::ERR|Failed to load resource/.test(t)) errors.push("console: " + t.slice(0, 200)); } });
    await page.evaluateOnNewDocument((ref, session, theme) => {
      localStorage.setItem("sportified-theme", theme);
      if (session) localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(session));
    }, REF, suite.persona ? sessionFor(suite.persona) : null, theme);
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    const t0 = Date.now();
    try {
      await page.goto(BASE + path, { waitUntil: "networkidle2", timeout: 30000 });
    } catch (e) { errors.push("goto: " + e.message); }
    await new Promise((r) => setTimeout(r, mode === "slow" ? 800 : 1300));
    if (action) { try { await action(page); } catch (e) { errors.push("action: " + e.message); } }
    const overflow = await page.evaluate(() => ({ clipped: (() => {
      const vw = window.innerWidth; const res = [];
      const skip = (el) => { for (let p = el; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (/(auto|scroll)/.test(cs.overflowX) && p !== el) return true; if (cs.display === "none" || cs.visibility === "hidden" || p.getAttribute("aria-hidden") === "true" || p.matches(".sr-only,[data-state=closed]")) return true; if (cs.position === "fixed") return true; } return false; };
      for (const el of document.querySelectorAll("main *")) { const r = el.getBoundingClientRect(); if (r.width && r.height && r.right > vw + 1 && !skip(el)) res.push(`${el.tagName.toLowerCase()}.${(el.className?.toString?.() ?? "").split(" ").slice(0, 3).join(".")} right=${Math.round(r.right)}`); }
      return res.slice(0, 3);
    })(), over: document.documentElement.scrollWidth - window.innerWidth, h1: [...document.querySelectorAll("h1")].map((h) => h.textContent.trim()).slice(0, 2), finalPath: location.pathname }));
    await page.evaluate(axeSrc);
    const axe = await page.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
      return r.violations.map((v) => ({ id: v.id, impact: v.impact, count: v.nodes.length, sample: v.nodes[0]?.target?.join(" ").slice(0, 100), html: v.nodes.slice(0,3).map((n) => n.html.slice(0, 260)), summary: (v.nodes[0]?.failureSummary ?? "").split("\n").slice(0, 3).join(" ").slice(0, 220) }));
    });
    const file = `${suiteName}-${name}-${width}-${theme}${mode === "ok" ? "" : "-" + mode}.png`;
    await page.screenshot({ path: nodePath.join(QA_DIR, "shots", file), fullPage: true });
    results.push({ file, name, path, width, theme, mode, ...overflow, errors, axe, ms: Date.now() - t0 });
    await page.close();
  }
}
await browser.close();
const out = nodePath.join(QA_DIR, `results-${suiteName}-${mode}.json`);
fs.writeFileSync(out, JSON.stringify({ results, blockedHosts: [...blockedHosts] }, null, 1));
console.log("done", suiteName, mode, results.length, "captures; blocked hosts:", [...blockedHosts].join(",") || "none");
