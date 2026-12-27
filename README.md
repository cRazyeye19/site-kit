# site-kit

An agent skill that takes a website from idea to polished and tested. It stops at key points to show you something real and ask for your gut reaction, so you don't need design vocabulary. It can also check or polish a site you already have.

**Example:** [The Lokal, Side A / Side B](https://crazyeye19.github.io/lokal-concept/), an unofficial restaurant concept checked with site-kit ([source](https://github.com/cRazyeye19/lokal-concept)).

![Site check report for The Lokal concept: 0 to fix, 3 to consider, 16 passed, next to two phone screenshots of the site](docs/site-check.png)

*Part of the real report for that site, laid out beside two of the phone screenshots the check saved.*

> **Status:** the checking path has been used on one real site, the example above. The new-site path has not been tried yet.

## What it does

- **New site:** gathers the facts, researches references, then shows you a mood board, three concepts and an opening screen before building the rest.
- **Existing site:** reviews the design and motion, fixes clear defects, and proposes bigger changes for you to decide.
- **Site check:** tests layout at five screen sizes, accessibility, touch targets, keyboard use, reduced motion, scrolling and Lighthouse scores, then writes a plain-language report with screenshots.

## Install

You need Node 22.12 or newer, and Microsoft Edge or Google Chrome.

Clone it into your agent's skills folder, such as `~/.claude/skills` for Claude Code, then install the tools:

```
git clone https://github.com/cRazyeye19/site-kit <skills folder>/site-kit
cd <skills folder>/site-kit/tools
npm ci
```

> **Security:** the checking tools depend on packages with known security warnings (see `npm audit`), so only point them at sites you trust.

## Use

Ask your agent:

- "Use site-kit to design a landing page for my bakery."
- "Use site-kit to check and polish the site in this folder."

You can also run the check yourself from the `site-kit` folder:

```
node tools/check.mjs <site folder or address>
```

Add `--quick` to skip Lighthouse. The report starts with a summary like this:

```
0 to fix, 3 to consider, 16 passed.
```

For a local site, the report and screenshots go in `.site-kit/report/` inside the site's folder. Add `.site-kit/` to that site's `.gitignore`.

It can't test a real phone, a screen reader or Safari, and it can't tell whether the design is any good.

## What is inside

- [`SKILL.md`](SKILL.md): the process
- [`RESEARCH.md`](RESEARCH.md): how to find and use references
- [`CHECKS.md`](CHECKS.md): how to run and read the site check
- [`tools/check.mjs`](tools/check.mjs): checks a site and writes the report
- [`tools/look.mjs`](tools/look.mjs): opens reference sites and saves screenshots
- [`reviewers/`](reviewers/): third-party review instructions, below

## Third-party work

Pinned versions are in [`reviewers/SOURCES.json`](reviewers/SOURCES.json). Each keeps its own license.

- [Impeccable](https://github.com/pbakaus/impeccable) by Paul Bakaus, [Apache 2.0](reviewers/impeccable/LICENSE). Instructions only, without its launcher and engine. `SKILL.md` was renamed to `ENTRY.md`.
- `improve-animations` from [emilkowalski/skills](https://github.com/emilkowalski/skills) by Emil Kowalski, [MIT](reviewers/improve-animations/LICENSE). `SKILL.md` was renamed to `ENTRY.md`.

## License

[MIT](LICENSE) for the original parts of site-kit. The work in `reviewers/` keeps the licenses listed above.
