// Checks a site and writes a plain-language report with screenshots.
// Usage: node check.mjs <folder or url> [--out <folder>] [--quick] [--approve]
// --quick skips Lighthouse and scroll smoothness, and sweeps fewer sizes. --approve saves this run's screenshots as the approved look. Exits with 1 if something failed.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { AxeBuilder } from "@axe-core/playwright";
import { SIZES, SWEEP, comparer, finger, mark, pool, readable } from "./layout.mjs";
import { args, browserPath, isUrl, launch, serve } from "./lib.mjs";

const opt = args(), target = opt._[0];
if (!target) { console.log("Usage: node check.mjs <folder or url> [--out <folder>] [--quick]"); process.exit(2); }
const local = !isUrl(target), root = local ? resolve(target) : process.cwd();
if (local && !existsSync(join(root, "index.html"))) { console.log(`No index.html in ${root}. Build the site first, or pass its address.`); process.exit(2); }
const configFile = join(root, "site-kit.config.mjs");
const config = local && existsSync(configFile) ? (await import(pathToFileURL(configFile))).default : {};
const out = resolve(opt.out || join(root, ".site-kit", "report")), shots = join(out, "screenshots"), marks = join(out, "problems"), approved = join(out, "..", "approved");
for (const d of [shots, marks]) { rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); }

const server = local ? await serve(root) : null, base = server ? server.url : target;
const at = (q = "") => new URL(q, base).href;
const states = config.states?.length ? config.states : [{ name: "Page as it opens" }];
const sizes = SIZES, PHONE = sizes[0];
const DESKTOP = sizes.find((s) => s[0] === "desktop");
const settle = config.settle ?? 1200;
const found = new Map(); // one entry per problem, with every place it shows up
const add = (level, area, text, where) => { const k = `${level}|${area}|${text}`; found.set(k, found.get(k) || { level, area, text, where: new Set() }); if (where) found.get(k).where.add(where); };
const passed = [], numbers = {}, started = Date.now();
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const line = (e) => String(e?.message || e).split("\n")[0].slice(0, 220);
const browser = await launch(), compare = await comparer(browser);

async function open(state, [, w, h, touch], extra = {}, wait = settle) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, ...extra });
  const page = await context.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(line(e)));
  page.on("response", (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`${r.status()} loading ${r.url().replace(base, "")}`); });
  await page.goto(at(state.query), { waitUntil: "load", timeout: 60000 });
  await page.waitForTimeout(wait);
  if (state.run) { await state.run(page); await page.waitForTimeout(wait); }
  return { page, errors, close: () => context.close() };
}

// ---- every state at every size
await pool(states.flatMap((state) => sizes.map((size) => [state, size])), 5, async ([state, size]) => {
  const where = `${state.name}, ${size[0]} (${size[1]}x${size[2]})`;
  let s;
  try {
    s = await open(state, size);
    const file = `${slug(state.name)}-${slug(size[0])}.png`, picture = await s.page.screenshot({ path: join(shots, file) });
    if (!opt.approve && existsSync(join(approved, file))) { const d = await compare.whole(readFileSync(join(approved, file)), picture); if (d > 0.005) add("look", "Changed look", `${d === 1 ? "Different size from" : `${(d * 100).toFixed(1)}% different from`} the approved picture: compare approved/${file} with report/screenshots/${file}`); }
    if (await s.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) add("fail", "Layout", "The page scrolls sideways", where);
    if (["phone", "desktop"].includes(size[0])) {
      const axe = await new AxeBuilder({ page: s.page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
      for (const v of axe.violations) add(["critical", "serious"].includes(v.impact) ? "fail" : "warn", "Accessibility", `${v.help} (${v.id}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join("; ")}`, where);
      for (const v of axe.incomplete) add("look", "Accessibility", `Could not judge by itself: ${v.help} (${v.id})`, where);
    }
    if (size[3]) for (const t of await targets(s.page)) add(t.size < 24 ? "fail" : "warn", "Touch", `"${t.name}" has a small tap area, aim for 44px`, `${where}: about ${t.size}px`);
    for (const e of s.errors) add("fail", "Browser errors", e, where);
  } catch (e) { add("fail", "Loading", line(e), where); }
  await s?.close();
});

const lap = (name) => console.log(`${name} done, ${Math.round((Date.now() - started) / 1000)} s`);
lap("Screens");

// ---- can every word be read, at many widths and heights
const swept = opt.quick ? SWEEP.filter((_, i) => i % 3 === 0) : SWEEP, unreadable = new Map();
await pool(states.flatMap((state) => swept.map((size) => [state, size])), 7, async ([state, [w, h]]) => {
  const small = Math.min(w, h) <= 500, fullPage = !config.states?.length;
  for (const wait of [Math.min(settle, 900), settle + 1500]) {
    let s;
    try {
      s = await open(state, ["", w, h, small], { reducedMotion: "reduce" }, wait);
      const problems = await readable(s.page, compare, { fullPage, ignore: config.ignore || [] });
      if (problems.length && wait < settle + 1500) { await s.close(); continue; } // look again after a longer wait before reporting
      for (const f of problems) {
        const key = `${state.name}|${f.level}|${f.text}`;
        if (!unreadable.has(key)) { const u = { state: state.name, ...f, sizes: new Set(), file: `${slug(state.name)}-${unreadable.size + 1}-${w}x${h}.png` }; unreadable.set(key, u); await mark(s.page, f.boxes, join(marks, u.file), fullPage); }
        unreadable.get(key).sizes.add(`${w}x${h}`);
      }
    } catch (e) { add("look", "Readable text", `Could not check: ${line(e)}`, `${state.name}, ${w}x${h}`); }
    await s?.close(); break;
  }
});
for (const u of unreadable.values()) add(u.level, "Readable text", u.text, `${u.state}, at ${u.sizes.size} of ${swept.length} sizes, such as ${[...u.sizes].slice(0, 5).join(", ")} (marked in problems/${u.file})`);
if (![...unreadable.values()].some((u) => u.level === "fail")) passed.push(`Every word can be read, in ${states.length} state(s) at ${swept.length} screen sizes`);

lap("Reading sweep");

// ---- a finger must be able to scroll the page from anywhere on the opening screen
{
  const s = await open(states[0], PHONE);
  try {
    const [, w, h] = PHONE, room = await s.page.evaluate(() => document.documentElement.scrollHeight - innerHeight), f = await finger(s.page), stuck = [];
    if (room > 200) {
      for (const [name, x] of [["left", 0.15], ["middle", 0.5], ["right", 0.85]]) for (const [part, y] of [["upper half", 0.48], ["lower half", 0.88]]) {
        await s.page.evaluate(() => scrollTo({ top: 0, behavior: "instant" })); await s.page.waitForTimeout(300);
        await f.swipe([w * x, h * y], [w * x, h * (y - 0.4)]);
        if ((await s.page.evaluate(() => scrollY)) < 50) stuck.push(`${name} of the ${part}`);
      }
      if (stuck.length) add("fail", "Touch", `Swiping up does not scroll the page from the ${stuck.join(", ")}`); else passed.push("Swiping scrolls the page from anywhere on the opening screen");
    }
  } catch (e) { add("fail", "Touch", line(e)); }
  await s.close();
}

// Measures the area that really responds to a tap, including invisible padding
async function targets(page) {
  return page.evaluate(async () => {
    const bad = [], wait = () => new Promise((r) => setTimeout(r, 60));
    for (const e of document.querySelectorAll("a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button]")) {
      const s = getComputedStyle(e); if (!e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) || e.closest("[inert]") || s.pointerEvents === "none") continue;
      // Links inside running text follow the line height, so they are exempt
      const p = e.closest("p,li"); if (e.tagName === "A" && s.display === "inline" && p && p.textContent.trim().length > e.textContent.trim().length * 2) continue;
      e.scrollIntoView({ block: "center", behavior: "instant" });
      // Measure only once it has stopped moving
      for (let i = 0, still = 0, last = ""; i < 40 && still < 5; i++) { await wait(); const b = e.getBoundingClientRect(), k = [b.x, b.y, b.width, b.height].map(Math.round).join(); still = k === last ? still + 1 : 0; last = k; }
      const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
      const x = r.x + r.width / 2, y = r.y + r.height / 2, hit = (dx, dy) => { const n = document.elementFromPoint(x + dx, y + dy); return n && (e.contains(n) || n.closest("label")?.control === e); };
      if (!hit(0, 0)) continue;
      const reach = (dx, dy) => { let n = 0; while (n < 44 && hit(dx * (n + 1), dy * (n + 1))) n++; return n; };
      const size = Math.min(reach(0, -1) + reach(0, 1), reach(-1, 0) + reach(1, 0)) + 1;
      if (size < 43) bad.push({ name: (e.getAttribute("aria-label") || e.innerText?.trim().split("\n")[0] || e.name || e.tagName).trim().slice(0, 40), size });
    }
    scrollTo({ top: 0, behavior: "instant" }); return bad;
  });
}

// ---- keyboard: every control reachable, every stop visible
{
  const s = await open(states[0], DESKTOP);
  try {
    const all = await s.page.evaluate(() => { let n = 0; for (const e of document.querySelectorAll("a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex='0']")) if (e.checkVisibility() && !e.closest("[inert]") && !e.disabled) e.dataset.siteKit = n++; return n; });
    const seen = new Set(), hidden = [];
    for (let i = 0; i < Math.min(all + 10, 200); i++) {
      await s.page.keyboard.press("Tab"); await s.page.waitForTimeout(40);
      const f = await s.page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const look = () => { const c = getComputedStyle(e); return [c.outlineStyle === "none" || c.outlineWidth === "0px" ? "" : c.outline, c.boxShadow, c.backgroundColor, c.borderColor, c.textDecorationLine].join(); }; const on = look(); e.blur(); const off = look(); e.focus({ preventScroll: true }); return { id: e.dataset.siteKit, name: (e.getAttribute("aria-label") || e.textContent || e.tagName).trim().slice(0, 40), visible: on !== off }; });
      if (!f) continue; if (seen.has(f.id)) break; seen.add(f.id); if (!f.visible) hidden.push(f.name);
    }
    hidden.forEach((n) => add("fail", "Keyboard", `No visible focus on "${n}"`));
    if (seen.size < all) add("warn", "Keyboard", `The Tab key reached ${seen.size} of ${all} controls`); else passed.push(`Keyboard reaches all ${all} controls${hidden.length ? "" : ", each with a visible focus"}`);
  } catch (e) { add("fail", "Keyboard", line(e)); }
  await s.close();
}

// ---- reduced motion
{
  const s = await open(states[0], DESKTOP, { reducedMotion: "reduce" });
  await s.page.evaluate(() => scrollTo({ top: innerHeight, behavior: "instant" })); await s.page.waitForTimeout(600);
  const n = await s.page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && (a.effect?.getTiming().iterations === Infinity || a.effect?.getTiming().duration > 400)).length);
  if (n) add("warn", "Motion", `${n} long animations still run when the visitor asks for reduced motion`); else passed.push("Reduced motion is respected");
  if (s.errors.length) s.errors.forEach((e) => add("fail", "Browser errors", e, "reduced motion")); await s.close();
}

// ---- scroll smoothness: first pass is cold, second pass is what repeat visitors get
if (!opt.quick) for (const [name, size, slow] of [["Desktop", DESKTOP, 1], ["Phone size, processor slowed 4x", sizes[0], 4]]) {
  const s = await open(states[0], [size[0], size[1], size[2], false]);
  if (slow > 1) await (await s.page.context().newCDPSession(s.page)).send("Emulation.setCPUThrottlingRate", { rate: slow });
  await s.page.mouse.move(size[1] / 2, size[2] / 2);
  const passes = [];
  for (let k = 0; k < 2; k++) {
    await s.page.evaluate(() => { scrollTo({ top: 0, behavior: "instant" }); }); await s.page.waitForTimeout(900);
    await s.page.evaluate(() => { window.__gaps = []; window.__on = true; let l = performance.now(); const t = (n) => { __gaps.push([n - l, scrollY]); l = n; if (window.__on) requestAnimationFrame(t); }; requestAnimationFrame(t); });
    const steps = Math.min(120, Math.ceil(await s.page.evaluate(() => document.documentElement.scrollHeight - innerHeight) / 100) + 3);
    for (let i = 0; i < steps; i++) { await s.page.mouse.wheel(0, 100); await s.page.waitForTimeout(80); }
    passes.push(await s.page.evaluate(() => { window.__on = false; const g = __gaps.slice(2), d = g.map((x) => x[0]).sort((a, b) => a - b), w = g.reduce((a, b) => (b[0] > a[0] ? b : a)); return { p95: Math.round(d[Math.floor(d.length * 0.95)]), slow: +((100 * d.filter((v) => v > 34).length) / d.length).toFixed(1), worst: Math.round(w[0]), where: Math.round(w[1]) }; }));
  }
  const [cold, warm] = passes; numbers[`Scroll: ${name}`] = `${warm.slow}% slow frames, worst ${warm.worst} ms (first visit: ${cold.slow}%, worst ${cold.worst} ms)`;
  if (warm.slow > 5) add("fail", "Scroll", `${warm.slow}% of frames are slow while scrolling`, name); else passed.push(`Scrolling is smooth: ${name}`);
  if (warm.worst > 120) add("warn", "Scroll", `One frame froze for ${warm.worst} ms near ${warm.where}px down the page`, name);
  else if (cold.worst > 120) add("look", "Scroll", `First visit only: one frame froze for ${cold.worst} ms near ${cold.where}px down the page. Usually one-time browser setup`, name);
  await s.close();
}

// ---- the site's own tests, from site-kit.config.mjs
await pool(config.tests || [], 4, async (t) => {
  const [w, h] = t.size || (t.touch ? [PHONE[1], PHONE[2]] : [1440, 900]), s = await open({ query: t.query }, ["", w, h, !!t.touch]);
  try { await t.run(s.page, t.touch ? await finger(s.page) : undefined); passed.push(t.name); } catch (e) { add("fail", "This site's own tests", `${t.name}: ${line(e)}`); }
  await s.close();
});

lap("Keyboard, motion, scrolling, and own tests");

// ---- things a page needs around the edges
{
  const s = await open(states[0], DESKTOP);
  const m = await s.page.evaluate(() => { const c = (q) => document.querySelector(q)?.content; return { title: document.title, description: c("meta[name=description]"), lang: document.documentElement.lang, icon: !!document.querySelector("link[rel~=icon]"), social: !!c("meta[property='og:image']"), noindex: /noindex/.test(c("meta[name=robots]") || ""), h1: document.querySelectorAll("h1").length }; });
  if (!m.title) add("fail", "Search and sharing", "No page title"); if (!m.description) add("warn", "Search and sharing", "No description"); if (!m.lang) add("fail", "Search and sharing", "No page language set");
  if (!m.icon) add("warn", "Search and sharing", "No tab icon"); if (!m.social) add("warn", "Search and sharing", "No preview image for shared links"); if (m.h1 !== 1) add("warn", "Search and sharing", `${m.h1} main headings, there should be one`);
  numbers.noindex = m.noindex; await s.close();
}
await browser.close();

// ---- Lighthouse, middle of three runs
if (!opt.quick) {
  try {
    const { launch: start } = await import("chrome-launcher"), lighthouse = (await import("lighthouse")).default, runs = [];
    for (let i = 0; i < 3; i++) {
      const chrome = await start({ chromePath: browserPath(), chromeFlags: ["--headless=new"], logLevel: "silent" });
      try { runs.push((await lighthouse(at(), { port: chrome.port, logLevel: "silent", output: "json" })).lhr); } finally { try { await chrome.kill(); } catch { /* Windows can hold its temp folder for a moment */ } }
      console.log(`Lighthouse run ${i + 1} of 3 done`);
    }
    const mid = runs.sort((a, b) => a.categories.performance.score - b.categories.performance.score)[1];
    numbers.lighthouse = Object.values(mid.categories).map((c) => `${c.title} ${Math.round(c.score * 100)}`).join(", ");
    numbers["Lighthouse speed, all runs"] = runs.map((r) => Math.round(r.categories.performance.score * 100)).join(", ");
    for (const id of ["largest-contentful-paint", "total-blocking-time", "cumulative-layout-shift"]) numbers[mid.audits[id].title] = mid.audits[id].displayValue;
    for (const c of Object.values(mid.categories)) {
      const score = Math.round(c.score * 100), why = c.auditRefs.filter((r) => r.weight > 0 && mid.audits[r.id].score !== null && mid.audits[r.id].score < 0.9).map((r) => mid.audits[r.id].title);
      const planned = c.id === "seo" && numbers.noindex;
      if (score < 90) add(planned ? "look" : "warn", "Lighthouse", `${c.title} scored ${score}. ${planned ? "The page is hidden from search engines on purpose, which costs points. " : ""}Points lost on: ${why.join("; ")}`);
      else passed.push(`Lighthouse ${c.title}: ${score}`);
    }
  } catch (e) { add("look", "Lighthouse", `Did not run: ${line(e)}`); }
}
server?.close();

// ---- report
const list = [...found.values()].sort((a, b) => (a.area + a.text).localeCompare(b.area + b.text)), of = (l) => list.filter((f) => f.level === l);
const show = (f) => { const w = [...f.where]; return `- **${f.area}:** ${f.text}${w.length ? `\n  - Seen on: ${w.slice(0, 4).join("; ")}${w.length > 4 ? `; and ${w.length - 4} more` : ""}` : ""}`; };
const part = (title, items) => (items.length ? `\n## ${title}\n${items.join("\n")}\n` : "");
delete numbers.noindex;
const report = `# Site check\n\n${target}\nChecked ${states.length} state(s) at ${sizes.length} screen sizes, and swept ${swept.length} sizes for text that cannot be read${opt.quick ? ", without Lighthouse" : ""}.\n\n**${of("fail").length} to fix, ${of("warn").length} to consider, ${passed.length} passed.**\n`
  + part("Fix these", of("fail").map(show)) + part("Consider these", of("warn").map(show)) + part("Needs a person to look", of("look").map(show))
  + part("Numbers", Object.entries(numbers).map(([k, v]) => `- ${k}: ${v}`)) + part("Passed", passed.map((p) => `- ${p}`))
  + "\n## Not covered by this check\n- A real phone, real network speeds, and other browsers such as Safari\n- A screen reader, and whether the words make sense\n- Whether the design is any good\n";
writeFileSync(join(out, "report.md"), report);
writeFileSync(join(out, "results.json"), JSON.stringify({ target, found: list.map((f) => ({ ...f, where: [...f.where] })), passed, numbers }, null, 2));
if (opt.approve) { rmSync(approved, { recursive: true, force: true }); cpSync(shots, approved, { recursive: true }); console.log(`Saved ${readdirSync(approved).length} approved pictures`); }
console.log(report); console.log("Saved to", out);
process.exit(of("fail").length ? 1 : 0);
