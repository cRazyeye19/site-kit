# Checks

`node "<kit>/tools/check.mjs" <folder or address>` writes `report.md`, `results.json`, and screenshots to `<folder>/.site-kit/report/` (for an address, to the current folder). Add `--quick` to skip Lighthouse while iterating, `--out` to save elsewhere. Run one check at a time; anything else busy on the computer makes the speed and scroll numbers wrong.

First use on a computer: run `npm ci` in `<kit>/tools`. It uses the installed Edge or Chrome.

## Reading the result
- **Scores are a safety net.** Aim for 90 or more in each Lighthouse category. When a strong design choice costs points, keep the choice and explain the miss.
- **Speed** varies between runs, so the report uses the middle of three. A local folder is served without compression, so a real host is often faster.
- **SEO** drops on purpose when a page is hidden from search engines.
- **Scroll** shows a first pass and a repeat pass. A freeze only in the first is usually the browser's one-time graphics setup. Lighthouse does not measure scrolling at all.
- **Contrast it could not judge** happens over canvas, images, or gradients. Measure those yourself: 4.5 for body text, 3 for large text.
- **Text covered by a picture or canvas** is not detected. Look for it in every screenshot, above all `phone-with-browser-bars`: a real phone shows far less height than its screen size suggests.
- **Confirm before fixing.** When a finding looks odd, reproduce it by hand first; the script can be wrong.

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

`page` is a Playwright page. Every state is checked at six sizes. When the user reports a bug, add a test for it here with the fix.
