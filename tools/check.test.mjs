// Pages with a known answer, so a change to the check cannot hide real problems or bring back false ones.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { comparer, oversized, photos, readable } from "./layout.mjs";
import { launch } from "./lib.mjs";

let browser, compare;
before(async () => { browser = await launch(); compare = await comparer(browser); });
after(() => browser.close());

const filler = "<p>Banana split with three scoops and a cherry</p>".repeat(60);
async function check(html, scroll = 0) {
  const page = await browser.newPage({ viewport: { width: 390, height: 664 } });
  await page.setContent(`<style>body{margin:0;font:18px/1.3 sans-serif;background:#fff;color:#000}p{margin:0}.bar{position:sticky;top:0;padding:10px 0}</style>${html}`);
  await page.evaluate((y) => scrollTo(0, y), scroll);
  const found = await readable(page, compare); await page.close();
  return { fails: found.filter((f) => f.level === "fail").map((f) => f.text), bars: found.filter((f) => f.bar) };
}

test("text behind a solid bar is not a failure", async () => {
  for (const scroll of [197, 207, 220]) {
    const r = await check(`<nav class="bar" style="background:#fc0">Beef Chicken Call Drinks</nav>${filler}`, scroll);
    assert.deepEqual(r.fails, []); assert.ok(r.bars.length);
  }
});
test("a solid button in a clear fixed bar hides the text behind it", async () => {
  for (const scroll of [200, 206, 212, 218]) {
    const r = await check(`<div style="position:fixed;bottom:0;left:0;right:0"><a style="display:block;background:rgb(20 90 60);color:#fff;padding:14px">Call us now to book a table</a></div>${filler}`, scroll);
    assert.deepEqual(r.fails, []);
  }
});
test("words of a see-through bar over page text fail", async () => {
  for (const color of ["transparent", "rgba(255,204,0,.3)", "rgb(255 204 0 / 30%)"]) {
    const r = await check(`<nav class="bar" style="background:${color}">Beef Chicken Call Drinks</nav>${filler}`, 220);
    assert.ok(r.fails.some((t) => t.includes("printed over")), color);
  }
});
test("page text on top of a bar fails", async () => {
  const r = await check(`<nav class="bar" style="background:#fc0">Beef Chicken Call Drinks</nav><div style="position:relative;z-index:2">${filler}</div>`, 220);
  assert.ok(r.fails.some((t) => t.includes("printed over")));
});
test("two overlapping lines on the page fail", async () => {
  const r = await check('<h1 style="margin:0">Opening hours</h1><p style="margin-top:-34px">Every day from nine to nine</p>');
  assert.ok(r.fails.some((t) => t.includes("printed over")));
});
test("a clean page passes", async () => assert.deepEqual((await check(filler)).fails, []));

test("photos() reads the file's real size and what the screen can use", async () => {
  const maker = await browser.newPage({ viewport: { width: 1200, height: 800 } }); await maker.setContent("<body style='background:linear-gradient(45deg,red,blue)'>"); const png = await maker.screenshot(); await maker.close();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await page.route("**/*", (r) => (r.request().url().endsWith(".png") ? r.fulfill({ body: png, contentType: "image/png" }) : r.fulfill({ contentType: "text/html", body: '<img src="small.png" style="width:240px;height:160px;rotate:-8deg"><img src="wide.png" srcset="wide.png 1200w" sizes="600px" style="width:600px"><div style="height:2000px"></div><img src="low.png" loading="lazy" style="width:300px;height:300px;object-fit:cover">' })));
  await page.goto("http://kit.test/");
  const [small, wide, low] = await photos(page); await page.close();
  assert.equal(small.width, 1200); assert.ok(small.need >= 480 && small.need < 600); assert.equal(small.first, true);
  assert.deepEqual([wide.width, wide.need], [1200, 1200]);
  assert.deepEqual([low.first, low.need], [false, 900]);
});
test("oversized() judges an opening photo by its opening use", () => {
  const use = (src, first, need, bytes = 120000) => ({ src, first, need, width: 1200, bytes });
  const names = (...screens) => oversized(screens).map((p) => p.src);
  assert.deepEqual(names([use("a", true, 490), use("a", false, 1200)]), ["a"]); // small at the top, large further down
  assert.deepEqual(names([use("a", false, 400), use("a", false, 1200)]), []); // the large use needs the file anyway
  assert.deepEqual(names([use("a", true, 300)], [use("a", true, 1100)]), []); // right for a bigger screen
  assert.deepEqual(names([use("a", true, 300, 9000)]), []); // too light to matter
});
