// Opens reference sites, takes desktop and phone screenshots, and records facts about them.
// Usage: node look.mjs <url> [more urls] --out <folder>
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { args, isUrl, launch } from "./lib.mjs";

const opt = args(), out = resolve(opt.out || "references");
if (!opt._.length || !opt._.every(isUrl)) { console.log("Usage: node look.mjs <url> [more urls] --out <folder>"); process.exit(2); }
mkdirSync(out, { recursive: true });
const browser = await launch(), results = [];

for (const url of opt._) {
  const name = new URL(url).hostname.replace(/^www\./, "") + (new URL(url).pathname.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 40) || "").replace(/^(.)/, "-$1");
  const r = { url, opened: false, screenshots: [] };
  for (const [device, w, h] of [["desktop", 1440, 900], ["phone", 390, 844]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    try {
      const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.waitForTimeout(4500);
      const wall = await page.evaluate(() => /captcha|verify you are human|just a moment|attention required|access denied|unusual traffic/i.test(document.title + " " + (document.body?.innerText || "").slice(0, 1500)));
      if (!res || res.status() >= 400 || wall) { r.blocked = `HTTP ${res?.status()}${wall ? ", asked for a human check" : ""}`; break; }
      r.opened = true; r.finalUrl = page.url(); r.title = await page.title();
      const moves = new Set();
      const shot = async (label) => { const f = `${name}-${device}-${label}.png`; await page.screenshot({ path: join(out, f) }); r.screenshots.push(f); };
      await shot("1");
      await page.mouse.move(w / 2, h / 2);
      for (let s = 2; s <= 5; s++) {
        for (let i = 0; i < Math.ceil(h / 100); i++) {
          await page.mouse.wheel(0, 100); await page.waitForTimeout(70);
          for (const a of await page.evaluate(() => document.getAnimations().slice(0, 40).map((a) => { const t = a.effect?.getTiming(); return `${a.transitionProperty || a.animationName || "script"} ${t?.duration}ms ${t?.easing}`; }))) if (moves.size < 25) moves.add(a);
        }
        await page.waitForTimeout(600); await shot(s);
      }
      if (device === "desktop") r.measured = await page.evaluate(() => {
        const css = (q) => { const e = document.querySelector(q); if (!e) return null; const s = getComputedStyle(e); return `${s.fontFamily.split(",")[0]} ${s.fontSize}/${s.lineHeight} weight ${s.fontWeight} ${s.color}`; };
        return { background: getComputedStyle(document.body).backgroundColor, body: css("body"), h1: css("h1"), h2: css("h2"), canvases: document.querySelectorAll("canvas").length, videos: document.querySelectorAll("video").length, pageHeight: document.documentElement.scrollHeight };
      });
      r.motion = [...new Set([...(r.motion || []), ...moves])];
    } catch (e) { r.blocked = r.opened ? undefined : e.message.split("\n")[0]; r.problem = e.message.split("\n")[0]; }
    await page.close();
  }
  results.push(r); console.log(r.opened ? "opened " : "BLOCKED", url, r.blocked || `${r.screenshots.length} screenshots`);
}
await browser.close();
writeFileSync(join(out, "references.json"), JSON.stringify(results, null, 2));
console.log("Saved to", out);
