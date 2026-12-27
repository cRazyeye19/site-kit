# site-kit

An agent skill that takes a website from idea to polished and tested, with short stops for a gut reaction. It can also check or polish an existing site.

## Install
Clone it into your skills folder, then install the tools:

```
git clone https://github.com/cRazyeye19/site-kit <skills folder>/site-kit
cd <skills folder>/site-kit/tools
npm ci
```

Needs Node 22.12 or newer, and Microsoft Edge or Google Chrome.

## What is inside
- `SKILL.md`: the process
- `RESEARCH.md`: how to find and use references
- `CHECKS.md`: how to run and read the site check
- `tools/look.mjs`: opens reference sites and saves screenshots
- `tools/check.mjs`: checks a site and writes a plain-language report
- `reviewers/`: third-party review instructions, below

## Status
The checking path has been used on one real site. The new-site path has not been tried yet. The checking tools depend on packages with known security warnings (see `npm audit`), so only point them at sites you trust.

## Third-party work
Pinned versions are in `reviewers/SOURCES.json`. Each keeps its own license.
- [Impeccable](https://github.com/pbakaus/impeccable), Apache 2.0. Instructions only, without its launcher and engine. `SKILL.md` was renamed to `ENTRY.md`.
- `improve-animations` from [emilkowalski/skills](https://github.com/emilkowalski/skills), MIT. `SKILL.md` was renamed to `ENTRY.md`.
