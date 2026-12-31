// Finds text that a visitor cannot read: covered, cut off, off the side, or printed over other text.
// Covered text is found by comparing two screenshots, one with all text made transparent. Where a letter
// should be and nothing changed, something is on top of it. This also works for canvas, images, and video.

// Phones are listed at the height left over once the browser's own bars are showing.
export const SIZES = [
  ["phone", 390, 664, true], ["small phone", 320, 568, true], ["Android phone", 360, 686, true], ["phone sideways", 750, 342, true],
  ["tablet", 820, 1080, true], ["laptop", 1280, 640, false], ["desktop", 1440, 900, false],
];

export const SWEEP = [
  // phones: every common width, from very short to bars hidden
  ...[320, 360, 390, 430].flatMap((w) => [480, 560, 620, 686, 750, 844].map((h) => [w, h])), [344, 740], [412, 915],
  // phones held sideways
  [568, 320], [667, 331], [750, 342], [863, 360], [932, 430],
  // in between, where layouts usually switch
  [480, 800], [540, 720], [600, 900], [680, 800], [735, 900], [768, 954], [820, 1080], [900, 700], [1024, 600], [1024, 1292],
  // laptops and desktops
  [1100, 700], [1280, 580], [1280, 720], [1366, 650], [1440, 900], [1600, 760], [1920, 950], [2560, 1300],
];

export async function pool(items, size, work) {
  const queue = [...items];
  await Promise.all(Array.from({ length: size }, async () => { while (queue.length) await work(queue.shift()); }));
}

// A blank page used only to compare pictures
export async function comparer(browser) {
  const page = await browser.newPage();
  const b64 = (b) => b.toString("base64");
  await page.evaluate(() => {
    window.pixels = async (b) => {
      const img = await createImageBitmap(await (await fetch("data:image/png;base64," + b)).blob());
      const c = new OffscreenCanvas(img.width, img.height), x = c.getContext("2d", { willReadFrequently: true });
      x.drawImage(img, 0, 0); return x.getImageData(0, 0, img.width, img.height);
    };
    window.changed = (a, b, i) => Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 24;
  });
  return {
    // For each box, the share of its pixels that changed
    boxes: (a, b, boxes) => page.evaluate(async ([a, b, boxes]) => {
      const [A, B] = await Promise.all([pixels(a), pixels(b)]);
      return boxes.map(([x, y, w, h]) => {
        let n = 0, all = 0;
        for (let j = Math.max(0, Math.floor(y)); j < Math.min(A.height, y + h); j++) for (let i = Math.max(0, Math.floor(x)); i < Math.min(A.width, x + w); i++) { all++; if (changed(A, B, (j * A.width + i) * 4)) n++; }
        return all ? n / all : -1;
      });
    }, [b64(a), b64(b), boxes]),
    // Share of the whole picture that differs, or 1 when the sizes differ
    whole: (a, b) => page.evaluate(async ([a, b]) => {
      const [A, B] = await Promise.all([pixels(a), pixels(b)]);
      if (A.width !== B.width || A.height !== B.height) return 1;
      let n = 0; for (let i = 0; i < A.data.length; i += 4) if (changed(A, B, i)) n++; return n / (A.data.length / 4);
    }, [b64(a), b64(b)]),
  };
}

const style = (page, css) => page.evaluate((css) => { window.__kitSheet ||= (() => { const s = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; return s; })(); window.__kitSheet.replaceSync(css); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, css);
const FREEZE = "*,*::before,*::after{animation-play-state:paused!important;transition:none!important}*{pointer-events:auto!important}";
const NO_TEXT = FREEZE + "*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;text-decoration-color:transparent!important}svg text,svg tspan{fill:transparent!important}";

// Returns [{ level, text, boxes }]
export async function readable(page, compare, { fullPage = false, ignore = [] } = {}) {
  await style(page, FREEZE);
  const letters = await page.evaluate(({ fullPage, ignore }) => {
    const W = document.documentElement.clientWidth, H = innerHeight, sy = fullPage ? scrollY : 0, out = [], range = document.createRange();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let id = 0;
    // A large pinned panel that a solid section scrolls over is a page turning, not covered text. It only counts
    // when the text was clear of that section as the panel became pinned, so text that is never readable still fails.
    const panels = new Map();
    const panelOf = (e) => {
      for (let p = e; p && p !== document.body; p = p.parentElement) {
        if (getComputedStyle(p).position !== "sticky" || p.offsetHeight < H / 2) continue;
        if (!panels.has(p)) {
          const now = p.getBoundingClientRect().top, was = [p.style.getPropertyValue("position"), p.style.getPropertyPriority("position")];
          p.style.setProperty("position", "static", "important"); const start = p.getBoundingClientRect().top;
          if (was[0]) p.style.setProperty("position", ...was); else p.style.removeProperty("position");
          panels.set(p, now - start); // how far the page has scrolled since it was pinned
        }
        return p;
      }
    };
    const solid = (n) => {
      const color = getComputedStyle(n).backgroundColor;
      if (!/^(IMG|VIDEO)$/.test(n.tagName) && (color === "transparent" || /^rgba\(|\/ /.test(color))) return false;
      for (let p = n; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.opacity !== "1" || s.position === "fixed") return false; }
      return true;
    };
    const turned = (e, panel, x, y) => {
      if (!panel || panels.get(panel) < 1) return false;
      let over = false;
      for (const n of document.elementsFromPoint(x, y)) {
        if (panel.contains(n)) return over;
        if (n.contains(panel) || !solid(n)) continue;
        if (n.getBoundingClientRect().top + panels.get(panel) < y) return false;
        over = true;
      }
      return false;
    };
    // Text that has scrolled behind a solid bar cannot be seen, even where the bar's own words are drawn over it.
    // A see-through bar does not count, so page text showing through its words is still reported.
    const behindBar = (e, x, y) => {
      for (const n of document.elementsFromPoint(x, y)) {
        if (n === e || e.contains(n)) return false;
        const alpha = getComputedStyle(n).backgroundColor.match(/(?:rgba\(.*,|\/) *([\d.]+)(%?)\)$/), color = getComputedStyle(n).backgroundColor;
        if (color === "transparent" || (alpha && alpha[1] / (alpha[2] ? 100 : 1) < 0.95)) continue;
        let bar = null, clear = false;
        for (let p = n; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.opacity < 0.95) clear = true; if (!bar && (s.position === "fixed" || (s.position === "sticky" && p.offsetHeight < H / 2))) bar = p; }
        if (bar && !clear && !bar.contains(e)) return true;
      }
      return false;
    };
    for (let node; (node = walk.nextNode()); ) {
      const e = node.parentElement, text = node.textContent.trim().replace(/\s+/g, " ");
      if (!/[\p{L}\p{N}]/u.test(text) || /^(SCRIPT|STYLE|NOSCRIPT|TITLE|OPTION|TEXTAREA)$/.test(e.tagName)) continue;
      if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.closest("[inert]") || (ignore.length && e.closest(ignore.join()))) continue;
      const clips = []; let skip = false, shaped = false;
      for (let p = e; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
        const s = getComputedStyle(p); if (/text/.test(s.webkitBackgroundClip || s.backgroundClip)) skip = true;
        if (s.overflowX === "visible" && s.overflowY === "visible" && s.clipPath === "none") continue;
        const r = p.getBoundingClientRect(); if (r.width <= 2 || r.height <= 2) skip = true; // text for screen readers only
        if (s.clipPath !== "none") shaped = true;
        if (s.overflowX !== "visible" || s.overflowY !== "visible") clips.push({ r, planned: /auto|scroll/.test(s.overflowX + s.overflowY) || s.textOverflow === "ellipsis" || s.webkitLineClamp !== "none" });
      }
      if (skip) continue;
      const mine = [], panel = panelOf(e);
      for (let i = 0; i < node.length; i++) {
        if (!/[\p{L}\p{N}]/u.test(node.data[i])) continue;
        range.setStart(node, i); range.setEnd(node, i + 1);
        const r = range.getClientRects()[0]; if (!r || r.width < 1) continue;
        const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
        if (turned(e, panel, cx, cy)) continue;
        const clip = clips.find(({ r: c }) => cx < c.left || cx > c.right || cy < c.top || cy > c.bottom);
        // elementsFromPoint respects clip-path, but only answers for what is on screen
        const seen = cx >= 0 && cx <= W && cy >= 0 && cy <= H, hidden = shaped && seen && !document.elementsFromPoint(cx, cy).includes(e);
        mine.push({ id, text: text.slice(0, 50), box: [r.x, r.y + sy, r.width, r.height], behind: behindBar(e, cx, cy), cut: !!clip || hidden, planned: !!clip?.planned || (shaped && !seen), side: cx < 0 || cx > W, away: !fullPage && (cy < 0 || cy > H) });
      }
      // Entirely out of view is a closed menu or a waiting slide, not a mistake
      if (mine.length && !mine.every((m) => m.cut || m.side)) { out.push(...mine.filter((m) => !m.planned && !m.away)); id++; }
    }
    return out;
  }, { fullPage, ignore });

  const shot = () => page.screenshot({ fullPage, scale: "css" });
  const withText = await shot(); await style(page, NO_TEXT);
  const without = await shot(); await style(page, FREEZE);
  const share = await compare.boxes(withText, without, letters.map(({ box: [x, y, w, h] }) => [x, y + h * 0.36, w, h * 0.42])); // the body of the letter only, so lines above and below cannot leak in
  letters.forEach((l, i) => { l.gone = !l.side && share[i] >= 0 && share[i] < 0.01; });

  const pinned = await page.evaluate((spots) => spots.map(([x, y]) => { for (let p = document.elementFromPoint(x, y); p && p !== document.body; p = p.parentElement) if (/fixed|sticky/.test(getComputedStyle(p).position)) return !p.querySelector("[data-kit]") && (getComputedStyle(p).position === "fixed" || p.offsetHeight < innerHeight / 2); return false; }), letters.filter((l) => l.gone).map((l) => [l.box[0] + l.box[2] / 2, l.box[1] + l.box[3] / 2 - (fullPage ? 0 : 0)]));
  letters.filter((l) => l.gone).forEach((l, i) => { l.pinned = pinned[i]; });
  letters.filter((l) => l.behind && !l.side).forEach((l) => { l.gone = l.pinned = true; });
  await style(page, "");

  // A pinned panel taller than the screen hides its lower part for as long as it stays pinned
  const tall = await page.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => { const s = getComputedStyle(e); return s.position === "sticky" && s.top !== "auto" && e.checkVisibility() && e.offsetHeight > innerHeight + 8 && e.parentElement.offsetHeight > e.offsetHeight + innerHeight / 2; }).map((e) => { const r = e.getBoundingClientRect(); return { name: e.id || e.className || e.tagName, box: [r.x, r.y, r.width, r.height] }; }));
  const found = tall.map((t) => ({ level: "warn", text: `A pinned panel ("${t.name}") is taller than the screen, so its lower part is hidden while it is pinned`, boxes: [t.box] })),
    groups = Map.groupBy(letters, (l) => l.id), lines = [];
  // Nobody can scroll to text that a pinned panel cuts off at the bottom
  found.push(...await page.evaluate(() => {
    const out = [], range = document.createRange();
    for (const e of document.querySelectorAll("body *")) {
      const s = getComputedStyle(e); if (s.position !== "sticky" || !/hidden|clip/.test(s.overflowY) || !e.checkVisibility()) continue;
      const box = e.getBoundingClientRect(), walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode()); ) {
        if (!n.data.trim() || !n.parentElement.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        range.selectNodeContents(n); const r = range.getBoundingClientRect(); if (r.width < 3 || r.height < 3 || r.bottom - r.height * 0.2 <= box.bottom || r.right < box.left || r.left > box.right) continue;
        let folded = false; for (let p = n.parentElement; p !== e; p = p.parentElement) if (getComputedStyle(p).clipPath !== "none") folded = true;
        if (!folded) out.push({ level: "fail", text: `Text does not fit in its pinned panel and can never be seen: "${n.data.trim().slice(0, 50)}"`, boxes: [[box.x, box.bottom - 6, box.width, 6]] });
      }
    }
    return out;
  }));
  for (const g of groups.values()) {
    const name = `"${g[0].text}${g[0].text.length === 50 ? "..." : ""}"`, gone = g.filter((l) => l.gone && !l.cut), cut = g.filter((l) => l.cut), side = g.filter((l) => l.side && !l.cut);
    const free = gone.filter((l) => !l.pinned), under = gone.filter((l) => l.pinned);
    if (free.length > 1) found.push({ level: "fail", text: `Text is covered, or the same color as what is behind it: ${name}`, boxes: free.map((l) => l.box) });
    if (under.length > 1) found.push({ level: "look", bar: name, text: `Text is under a bar or panel that stays on screen: ${name}`, boxes: under.map((l) => l.box) });
    if (cut.length > 1) found.push({ level: "fail", text: `Text is cut off by its box: ${name}`, boxes: g.map((l) => l.box) });
    if (side.length > 1) found.push({ level: "fail", text: `Text runs off the side of the screen: ${name}`, boxes: g.map((l) => l.box) });
    for (const row of Map.groupBy(g.filter((l) => !l.gone && !l.cut), (l) => Math.round(l.box[1])).values()) {
      const x = Math.min(...row.map((l) => l.box[0])), r = Math.max(...row.map((l) => l.box[0] + l.box[2])), [, y, , h] = row[0].box;
      lines.push({ id: g[0].id, name, x, r, y: y + h * 0.24, b: y + h * 0.78 });
    }
  }
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const a = lines[i], b = lines[j]; if (a.id === b.id) continue;
    if (Math.min(a.r, b.r) - Math.max(a.x, b.x) > 4 && Math.min(a.b, b.b) - Math.max(a.y, b.y) > 3) found.push({ level: "fail", text: `Text is printed over other text: ${a.name} and ${b.name}`, boxes: [a, b].map((l) => [l.x, l.y, l.r - l.x, l.b - l.y]) });
  }
  return found;
}

// Lists the photos on the page with the pixels in the file and the pixels the screen can use. Photos set as CSS backgrounds are not covered.
export async function photos(page) {
  return page.evaluate(async () => {
    const list = [...document.images], out = [], first = new Map(list.map((i) => { const r = i.getBoundingClientRect(); return [i, r.top + scrollY < innerHeight && r.bottom + scrollY > 0]; }));
    for (const i of list) i.loading = "eager";
    for (const i of list) {
      await Promise.race([i.decode().catch(() => 0), new Promise((r) => setTimeout(r, 8000))]);
      const src = i.currentSrc, r = i.getBoundingClientRect(), w = Math.max(i.offsetWidth, r.width), h = Math.max(i.offsetHeight, r.height);
      if (!src || /^(data|blob):|\.svg([?#]|$)/i.test(src) || w < 2 || h < 2 || !i.checkVisibility()) continue;
      const file = new Image(); file.src = src; await file.decode().catch(() => 0); if (!file.naturalWidth) continue; // the real size, since srcset changes naturalWidth
      const fit = getComputedStyle(i).objectFit, scale = Math[/contain|scale-down/.test(fit) ? "min" : "max"](w / file.naturalWidth, h / file.naturalHeight);
      out.push({ src, first: first.get(i), width: file.naturalWidth, need: Math.ceil(file.naturalWidth * scale * devicePixelRatio), bytes: performance.getEntriesByName(src)[0]?.encodedBodySize || 0 });
    }
    return out;
  });
}

// Takes one photos() list per screen, and returns the files with at least twice the width any of those screens can use.
// A photo on the opening screen is judged there alone, since a bigger use further down does not make its early download worth it.
export function oversized(screens, smallest = 50000) {
  const worst = new Map();
  for (const list of screens) for (const [src, uses] of Map.groupBy(list, (p) => p.src)) {
    const top = uses.filter((u) => u.first), big = (top.length ? top : uses).reduce((a, b) => (b.need > a.need ? b : a));
    if (!worst.has(src) || big.need > worst.get(src).need) worst.set(src, { ...big, first: !!top.length || !!worst.get(src)?.first });
    else if (top.length) worst.get(src).first = true;
  }
  return [...worst.values()].filter((p) => p.width >= p.need * 2 && p.bytes >= smallest).sort((a, b) => b.bytes - a.bytes);
}

// Saves a screenshot with a red box around each problem
export async function mark(page, boxes, path, fullPage) {
  await page.evaluate(({ boxes, sy }) => {
    const layer = document.createElement("div"); layer.id = "__kitMarks"; layer.style.cssText = "position:absolute;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none";
    for (const [x, y, w, h] of boxes) { const d = document.createElement("div"); d.style.cssText = `position:absolute;left:${x + scrollX - 2}px;top:${y + sy - 2}px;width:${w + 4}px;height:${h + 4}px;background:rgba(255,0,60,.35);outline:2px solid #ff003c`; layer.append(d); }
    document.documentElement.append(layer);
  }, { boxes, sy: fullPage ? 0 : await page.evaluate(() => scrollY) });
  await page.screenshot({ path, fullPage, scale: "css" });
  await page.evaluate(() => document.getElementById("__kitMarks").remove());
}

// Real touch input through the browser, so the page decides between scrolling and dragging as it would on a phone
export async function finger(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
  return {
    async swipe([x1, y1], [x2, y2], steps = 14) {
      await send("touchStart", [[x1, y1]]);
      for (let i = 1; i <= steps; i++) { await send("touchMove", [[x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps]]); await page.waitForTimeout(16); }
      await send("touchEnd", []); await page.waitForTimeout(900);
    },
    async tap(selector) { await page.tap(selector); await page.waitForTimeout(300); },
  };
}
