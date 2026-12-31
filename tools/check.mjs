// Checks a site and writes a plain-language report with screenshots.
// Usage: node check.mjs <folder or url> [--out <folder>] [--full] [--approve]
// --full sweeps every size and adds Lighthouse and scroll smoothness, for the hand-over. --approve saves this run's screenshots as the approved look.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { AxeBuilder } from "@axe-core/playwright";
import { SIZES, SWEEP, comparer, finger, mark, oversized, photos, pool, readable } from "./layout.mjs";
import { args, browserPath, isUrl, launch, serve } from "./lib.mjs";

const opt = args(), target = opt._[0];
if (!target) { console.log("Usage: node check.mjs <folder or url> [--out <folder>] [--full]"); process.exit(2); }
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
// Several browsers, so the steps can run side by side without waiting for each other
const browsers = await Promise.all([launch(), launch(), launch(), launch()]), browser = browsers[0], comparers = await Promise.all(browsers.map((b) => comparer(b)));
let turn = 0; const compare = { boxes: (...a) => comparers[turn++ % 4].boxes(...a), whole: (...a) => comparers[turn++ % 4].whole(...a) };

// Returns once two pictures in a row are the same, or after the longest wait
async function still(page, longest) {
  const end = Date.now() + longest; let last;
  await page.waitForTimeout(Math.min(longest, 250));
  while (Date.now() < end) { const now = await page.screenshot({ scale: "css" }); if (last?.equals(now)) return; last = now; await page.waitForTimeout(150); }
}

async function open(state, [, w, h, touch], extra = {}, wait = settle, from = browser) {
  const context = await from.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, ...extra });
  const page = await context.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(line(e)));
  page.on("response", (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`${r.status()} loading ${r.url().replace(base, "")}`); });
  await page.goto(at(state.query), { waitUntil: "load", timeout: 60000 });
  await page.evaluate(() => document.fonts.ready.then(() => 0)); await still(page, wait);
  if (state.run) { await state.run(page); await still(page, wait); }
  return { page, errors, close: () => context.close() };
}

// ---- every state at every size. Still pictures use reduced motion, so nothing has to finish moving first
const screens = async () => { await pool(sizes, 7, async (size) => { const measured = []; for (const state of states) {
  const where = `${state.name}, ${size[0]} (${size[1]}x${size[2]})`;
  let s;
  try {
    s = await open(state, size, { reducedMotion: "reduce" }, settle, browsers[1 + (sizes.indexOf(size) % 3)]);
    const file = `${slug(state.name)}-${slug(size[0])}.png`, picture = await s.page.screenshot({ path: join(shots, file) });
    if (!opt.approve && existsSync(join(approved, file))) { const before = readFileSync(join(approved, file)); let d = await compare.whole(before, picture); for (let i = 0; d > 0.01 && i < 2; i++) { await s.page.waitForTimeout(1200); d = await compare.whole(before, await s.page.screenshot({ path: join(shots, file) })); } if (d > 0.01) add("look", "Changed look", `${d === 1 ? "Different size from" : `${(d * 100).toFixed(1)}% different from`} the approved picture: compare approved/${file} with report/screenshots/${file}`); }
    if (await s.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) add("fail", "Layout", "The page scrolls sideways", where);
    if (size === PHONE || (size === DESKTOP && (opt.full || !state.run))) {
      const axe = await new AxeBuilder({ page: s.page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
      for (const v of axe.violations) add(["critical", "serious"].includes(v.impact) ? "fail" : "warn", "Accessibility", `${v.help} (${v.id}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join("; ")}`, where);
      for (const v of axe.incomplete) add("look", "Accessibility", `Could not judge by itself: ${v.help} (${v.id})`, where);
    }
    if (size[3]) for (const t of await targets(s.page, measured)) add(t.size < 24 ? "fail" : "warn", "Touch", `"${t.name}" has a small tap area, aim for 44px`, `${where}: about ${t.size}px`);
    for (const e of s.errors) add("fail", "Browser errors", e, where);
  } catch (e) { add("fail", "Loading", line(e), where); }
  await s?.close();
} }); lap("Screens"); };

const lap = (name) => console.log(`${name} done, ${Math.round((Date.now() - started) / 1000)} s`);

// ---- can every word be read, at many widths and heights
const swept = opt.full ? SWEEP : SWEEP.filter((_, i) => i % 2 === 0), unreadable = new Map(), fullPage = !config.states?.length, isSmall = ([w, h]) => Math.min(w, h) <= 500;
const look = { fullPage, ignore: config.ignore || [] };
const deal = (list, hands) => Array.from({ length: hands }, (_, i) => list.filter((_, j) => j % hands === i)).filter((l) => l.length);
// One page is loaded and resized through its share of the sizes. A state that cannot be repeated gets a fresh page each time.
const lanes = states.flatMap((state) => [true, false].flatMap((small) => { const list = swept.filter((z) => isSmall(z) === small); return state.run && !state.repeat ? list.map((z) => [state, [z]]) : deal(list, states.length > 3 ? 1 : 3).map((l) => [state, l]); }));
let lane = 0;
const sweep = async () => { await pool(lanes, 9, async ([state, list]) => {
  let s; const from = browsers[1 + (lane++ % 3)];
  for (const [w, h] of list) try {
    if (!s) s = await open(state, ["", w, h, isSmall([w, h])], { reducedMotion: "reduce" }, Math.min(settle, 900), from);
    else { await s.page.setViewportSize({ width: w, height: h }); await s.page.waitForTimeout(120); if (state.run) await state.run(s.page); await s.page.waitForTimeout(state.run ? 260 : 120); }
    if (!(await readable(s.page, compare, look)).length) continue;
    // Something looks wrong: confirm it on a freshly loaded page, with a longer wait, before reporting it
    const again = await open(state, ["", w, h, isSmall([w, h])], { reducedMotion: "reduce" }, settle + 1500, from);
    for (const f of await readable(again.page, compare, look)) {
      const key = `${state.name}|${f.level}|${f.text}`;
      if (!unreadable.has(key)) { const u = { state: state.name, ...f, sizes: new Set(), file: `${slug(state.name)}-${unreadable.size + 1}-${w}x${h}.png` }; unreadable.set(key, u); await mark(again.page, f.boxes, join(marks, u.file), fullPage); }
      unreadable.get(key).sizes.add(`${w}x${h}`);
    }
    await again.close();
  } catch (e) { add("look", "Readable text", `Could not check: ${line(e)}`, `${state.name}, ${w}x${h}`); await s?.close(); s = null; }
  await s?.close();
});
// Text passing behind a bar is normal while scrolling, so each state gets one line for all of it
for (const [state, list] of Map.groupBy([...unreadable.values()].filter((u) => u.bar), (u) => u.state)) add("look", "Readable text", `${list.length} piece(s) of text pass behind a bar or panel that stays on screen: ${list.slice(0, 4).map((u) => u.bar).join(", ")}${list.length > 4 ? ", and more" : ""}. Normal if a visitor can scroll them clear`, `${state} (marked in ${list.slice(0, 3).map((u) => "problems/" + u.file).join(", ")})`);
for (const u of [...unreadable.values()].filter((u) => !u.bar)) add(u.level, "Readable text", u.text, `${u.state}, at ${u.sizes.size} of ${swept.length} sizes, such as ${[...u.sizes].slice(0, 5).join(", ")} (marked in problems/${u.file})`);
if (![...unreadable.values()].some((u) => u.level === "fail")) passed.push(`Every word can be read, in ${states.length} state(s) at ${swept.length} screen sizes`);

lap("Reading sweep"); };

// ---- a finger must be able to scroll the page from anywhere on the opening screen
const jobs = [async () => {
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
}];

// Measures the area that really responds to a tap, including invisible padding
async function targets(page, measured) {
  const { bad, keys } = await page.evaluate(async (measured) => {
    const keys = [], bad = [], wait = () => new Promise((r) => setTimeout(r, 30));
    for (const e of document.querySelectorAll("a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button]")) {
      const s = getComputedStyle(e); if (!e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) || e.closest("[inert]") || s.pointerEvents === "none") continue;
      // Links inside running text follow the line height, so they are exempt
      const p = e.closest("p,li"); if (e.tagName === "A" && s.display === "inline" && p && p.textContent.trim().length > e.textContent.trim().length * 2) continue;
      const key = [e.tagName, e.id, e.textContent.trim().slice(0, 60), e.offsetWidth, e.offsetHeight].join("|"); if (measured.includes(key)) continue; keys.push(key);
      e.scrollIntoView({ block: "center", behavior: "instant" });
      // Measure only once it has stopped moving
      for (let i = 0, still = 0, last = ""; i < 80 && still < 4; i++) { await wait(); const b = e.getBoundingClientRect(), k = [b.x, b.y, b.width, b.height].map(Math.round).join(); still = k === last ? still + 1 : 0; last = k; }
      const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
      const x = r.x + r.width / 2, y = r.y + r.height / 2, hit = (dx, dy) => { const n = document.elementFromPoint(x + dx, y + dy); return n && (e.contains(n) || n.closest("label")?.control === e); };
      if (!hit(0, 0)) continue;
      const reach = (dx, dy) => { let n = 0; while (n < 44 && hit(dx * (n + 1), dy * (n + 1))) n++; return n; };
      const size = Math.min(reach(0, -1) + reach(0, 1), reach(-1, 0) + reach(1, 0)) + 1;
      if (size < 43) bad.push({ name: (e.getAttribute("aria-label") || e.innerText?.trim().split("\n")[0] || e.name || e.tagName).trim().slice(0, 40), size });
    }
    scrollTo({ top: 0, behavior: "instant" }); return { bad, keys };
  }, measured);
  measured.push(...keys); return bad;
}

// ---- keyboard: every control reachable, every stop visible
jobs.push(async () => {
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
});

// ---- photos much larger than the space they fill, on sharp screens
jobs.push(async () => {
  for (const state of states.filter((s) => !s.run)) try {
    const seen = [];
    for (const [size, deviceScaleFactor] of [[PHONE, 3], [DESKTOP, 2]]) { const s = await open(state, size, { deviceScaleFactor }); try { seen.push(await photos(s.page)); } finally { await s.close(); } }
    for (const p of oversized(seen)) add("warn", "Photos", `${decodeURIComponent(p.src.split(/[?#]/)[0].split("/").pop())} is ${p.width} px wide (${Math.round(p.bytes / 1000)} KB), but ${p.first ? "the opening screen" : "the page"} needs about ${p.need} px. Use a smaller copy there`, state.name);
  } catch (e) { add("look", "Photos", `Could not check: ${line(e)}`, state.name); }
});

// ---- reduced motion
{
  const s = await open(states[0], DESKTOP, { reducedMotion: "reduce" });
  await s.page.evaluate(() => scrollTo({ top: innerHeight, behavior: "instant" })); await s.page.waitForTimeout(600);
  const n = await s.page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && (a.effect?.getTiming().iterations === Infinity || a.effect?.getTiming().duration > 400)).length);
  if (n) add("warn", "Motion", `${n} long animations still run when the visitor asks for reduced motion`); else passed.push("Reduced motion is respected");
  if (s.errors.length) s.errors.forEach((e) => add("fail", "Browser errors", e, "reduced motion")); await s.close();
}

// ---- the site's own tests, from site-kit.config.mjs
jobs.push(...(config.tests || []).map((t) => async () => {
  const [w, h] = t.size || (t.touch ? [PHONE[1], PHONE[2]] : [1440, 900]), s = await open({ query: t.query }, ["", w, h, !!t.touch]);
  try { await t.run(s.page, t.touch ? await finger(s.page) : undefined); passed.push(t.name); } catch (e) { add("fail", "This site's own tests", `${t.name}: ${line(e)}`); }
  await s.close();
}));
await Promise.all([screens().then(sweep), pool(jobs, 5, (job) => job()).then(() => lap("Keyboard, touch, and own tests"))]);


// ---- scroll smoothness: first pass is cold, second pass is what repeat visitors get
if (opt.full) for (const [name, size, slow] of [["Desktop", DESKTOP, 1], ["Phone size, processor slowed 4x", sizes[0], 4]]) {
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

// ---- things a page needs around the edges
{
  const s = await open(states[0], DESKTOP);
  const m = await s.page.evaluate(() => { const c = (q) => document.querySelector(q)?.content; return { title: document.title, description: c("meta[name=description]"), lang: document.documentElement.lang, icon: !!document.querySelector("link[rel~=icon]"), social: !!c("meta[property='og:image']"), noindex: /noindex/.test(c("meta[name=robots]") || ""), h1: document.querySelectorAll("h1").length }; });
  if (!m.title) add("fail", "Search and sharing", "No page title"); if (!m.description) add("warn", "Search and sharing", "No description"); if (!m.lang) add("fail", "Search and sharing", "No page language set");
  if (!m.icon) add("warn", "Search and sharing", "No tab icon"); if (!m.social) add("warn", "Search and sharing", "No preview image for shared links"); if (m.h1 !== 1) add("warn", "Search and sharing", `${m.h1} main headings, there should be one`);
  numbers.noindex = m.noindex; await s.close();
}
await Promise.all(browsers.map((b) => b.close()));

// ---- Lighthouse, middle of three runs
if (opt.full) {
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
    const main = mid.audits["largest-contentful-paint-element"]?.details?.items?.[0]?.items?.[0]?.node; if (main) numbers["Largest item on the opening screen"] = `\`${main.snippet.replace(/\s+/g, " ").slice(0, 120)}\``;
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
const took = Math.round((Date.now() - started) / 1000);
const report = `# Site check\n\n${target}\nChecked ${states.length} state(s) at ${sizes.length} screen sizes, and swept ${swept.length} sizes for text that cannot be read${opt.full ? "" : ". Speed and scroll smoothness were not measured (add --full)"}.\n\n**${of("fail").length} to fix, ${of("warn").length} to consider, ${passed.length} passed.**\n`
  + part("Fix these", of("fail").map(show)) + part("Consider these", of("warn").map(show)) + part("Needs a person to look", of("look").map(show))
  + part("Numbers", Object.entries(numbers).map(([k, v]) => `- ${k}: ${v}`)) + part("Passed", passed.map((p) => `- ${p}`))
  + "\n## Not covered by this check\n- A real phone, real network speeds, and other browsers such as Safari\n- A screen reader, and whether the words make sense\n- Whether the design is any good\n";
writeFileSync(join(out, "report.md"), report);
writeFileSync(join(out, "results.json"), JSON.stringify({ target, found: list.map((f) => ({ ...f, where: [...f.where] })), passed, numbers }, null, 2));
if (opt.approve) { rmSync(approved, { recursive: true, force: true }); cpSync(shots, approved, { recursive: true }); console.log(`Saved ${readdirSync(approved).length} approved pictures`); }
console.log(report); console.log("Saved to", out, `(${took} s)`);
process.exit(of("fail").length ? 1 : 0);
