# Checks

`node "<kit>/tools/check.mjs" <folder or address>` writes `report.md`, `results.json`, and screenshots to `<folder>/.site-kit/report/` (for an address, to the current folder). The plain command is for everyday use. Add `--full` once, before handing over: it sweeps every size and adds Lighthouse and scroll smoothness. Add `--out` to save elsewhere. Run one check at a time; anything else busy on the computer makes the speed and scroll numbers wrong.

Run it as a background command if you can, not in a subagent. While it runs, leave the site's files alone, or the results will mix two versions. During the plain check you can read or plan. Before `--full`, let every subagent and other command finish, then start nothing else until it is done. Each run deletes the last run's screenshots in the same output folder, so finish looking at them first.

First use on a computer: run `npm ci` in `<kit>/tools`. It uses the installed Edge or Chrome.

## Reading the result
- **Scores are a safety net.** Aim for 90 or more in each Lighthouse category. When a strong design choice costs points, keep the choice and explain the miss.
- **Speed** varies between runs, so the report uses the middle of three. A local folder is served without compression, so a real host is often faster.
- **Photos** lists files with at least twice the width a sharp phone or desktop screen can use, when they are 50 KB or more. Start with those on the opening screen: they compete with the main photo and delay it. It cannot see photos set as CSS backgrounds.
- **SEO** drops on purpose when a page is hidden from search engines.
- **Scroll** shows a first pass and a repeat pass. A freeze only in the first is usually the browser's one-time graphics setup. Lighthouse does not measure scrolling at all.
- **Contrast it could not judge** happens over canvas, images, or gradients. Measure those yourself: 4.5 for body text, 3 for large text.
- **Readable text** is checked at many widths and heights by hiding all text and comparing pictures: where a word should be and nothing changed, something covers it. Open the marked picture in `report/problems/` before fixing. It cannot see words drawn inside a canvas or image. Text passing behind a solid bar gets one line per state: check that the first and last lines of the page can be scrolled clear of the bar.
- **Phone sizes** use the height left once the browser's bars are showing, about 660 to 690 on a common phone. Judge phone designs at that height, never at the full screen height.
- **Changed look** compares screenshots with the last approved ones. When a change was intended, it is only a reminder.
- **Confirm before fixing.** When a finding looks odd, reproduce it by hand first; the script can be wrong.

## Looking at the screenshots
Give yourself the same help a careful reviewer would have:
1. Say what the screen should show, from `DESIGN.md`.
2. Go through the list: words covered or cut, things touching or overlapping, uneven gaps, something missing, one part much too small or large.
3. Compare with the approved picture if there is one. Otherwise compare the phone, sideways, and desktop pictures with each other.

Once the user says a version looks right, run the check with `--approve`. Only the user's yes makes a picture approved.

## Changing these tools
Run `npm test` in `<kit>/tools`. When the check misses a real problem or reports a false one, add that case to `check.test.mjs` with the fix.

## By hand, every time
- Use the whole page with only the keyboard.
- Read the page as a first-timer: is it obvious what this is and what to do?
- Scroll fast, stop halfway, reverse, and resize.

A real phone, a screen reader, and Safari are outside these tools. Say so in the hand-over.

## `site-kit.config.mjs`
Put this in the site folder when the page has states or interactions that the opening view does not show. The check runs this file, so use it only for the user's own sites.

```js
export default {
  settle: 1200, // ms to wait after loading
  states: [
    { name: "Opening" },
    { name: "Menu open", query: "?x=1", run: async (page) => { await page.click("#menu"); } },
  ],
  tests: [
    { name: "Booking button opens the form", size: [390, 844], run: async (page) => {
      await page.click("text=Book"); if (!(await page.isVisible("form"))) throw new Error("no form");
    } },
  ],
};
```

`page` is a Playwright page. Every state is photographed at seven sizes and swept for unreadable text at 25, or 49 with `--full`. Still pictures use reduced motion; `tests` run with normal motion, so test anything that depends on an animation finishing there. Add `repeat: true` to a state whose `run` can safely run again after a resize, such as scrolling to a place. It makes the sweep much faster. Add `touch: true` to a test to run it on a phone with real touch input: `run` then also gets `finger.swipe([x, y], [x, y])` and `finger.tap(selector)`. Anything that can be dragged needs two of these: the drag works, and a swipe up across it still scrolls the page. List selectors in `ignore: []` when text is covered on purpose. When the user reports a bug, add a test for it here with the fix.
