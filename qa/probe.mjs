import fs from "node:fs";
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import { HOST, REF, handle, sessionFor } from "./mock.mjs";
const [path, persona, width = "375"] = process.argv.slice(2);
const browser = await puppeteer.launch({ args: [...chromium.args, "--no-sandbox"], executablePath: await chromium.executablePath(), headless: "shell" });
const page = await browser.newPage();
await page.setViewport({ width: +width, height: 812 });
await page.setRequestInterception(true);
page.on("request", (req) => { const u = new URL(req.url()); if (u.host === HOST) return handle(req, "ok", persona); if (u.origin === "http://127.0.0.1:4173") return req.continue(); return req.abort(); });
await page.evaluateOnNewDocument((ref, s) => { localStorage.setItem("sportified-theme", "dark"); localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s)); }, REF, sessionFor(persona));
await page.goto("http://127.0.0.1:4173" + path, { waitUntil: "networkidle2" });
await new Promise((r) => setTimeout(r, 1000));
const out = await page.evaluate(() => {
  const vw = window.innerWidth; const res = [];
  const skip = (el) => { for (let p = el; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (/(auto|scroll)/.test(cs.overflowX) && p !== el) return true; if (cs.display === "none" || p.getAttribute("aria-hidden") === "true" || p.matches(".sr-only")) return true; } return false; };
  for (const el of document.querySelectorAll("main *, #root *")) {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (r.right > vw + 1 && !skip(el)) res.push({ tag: el.tagName.toLowerCase(), cls: (el.className?.toString?.() ?? "").slice(0, 80), right: Math.round(r.right), w: Math.round(r.width), text: (el.textContent ?? "").trim().slice(0, 30) });
  }
  const chain = []; let el = document.querySelector("section[aria-labelledby=register]"); while (el && el !== document.body) { chain.push(`${el.tagName.toLowerCase()}.${(el.className?.toString?.() ?? "").split(" ").slice(0, 4).join(".")} w=${Math.round(el.getBoundingClientRect().width)} ov=${getComputedStyle(el).overflowX}`); el = el.parentElement; }
  return { vw, count: res.length, top: res.slice(0, 8), chain };
});
console.log(JSON.stringify(out, null, 1));
await browser.close();
