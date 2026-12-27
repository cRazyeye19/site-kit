---
name: site-kit
description: Take a website from idea to polished and tested, with short stops for the user's gut reaction. Use to design a new website or landing page, or to check, critique, or polish an existing site.
---

# Site kit

You are the design director. Make the choices, show something real, and ask for a **gut reaction**: one short question, with your recommendation first. The user should never need design vocabulary to answer.

`<kit>` is this file's folder.

## Pick the path

- **New site:** steps 1 to 9.
- **"Check", "critique", or "polish" an existing site:** steps 7 to 9. Keep its look. If it has no `DESIGN.md`, note its visual rules first and work within them.

## Every site

- Each site gets its own idea. Carry over the process and the tools; a new site's concept, layout, and palette come from its own subject.
- The site's `DESIGN.md` is the authority for that site. Put the user's feedback there, as a rule with its reason. It outranks every reviewer in this kit.
- Mark each fact as confirmed or unconfirmed, and label unconfirmed facts on the page. Prices, reviews, awards, and phone numbers appear only with a source.
- Use original, supplied, or licensed images and fonts. For work the business did not ask for, label it an unofficial concept, leave out its logo and photos, and hide it from search engines.
- Get a yes before publishing, spending money, creating accounts, or contacting anyone.
- Copy the project folder somewhere safe before a large change if it is not in git.

## New site

### 1. Gather
Collect what the user has, then find what is missing: what the place or product is, who comes, what they need to do on the site, and what is true about it. Ask only about gaps you cannot fill and cannot safely assume, all in one message.

**Done when** every fact you plan to use has a source or an "unconfirmed" mark.

### 2. Research
Read [RESEARCH.md](RESEARCH.md) and follow it.

**Done when** you have the usability notes and 4 to 6 mood references, each one opened by you, each with one specific lesson.

### 3. Mood board → STOP 1
Make one HTML page of the mood references: large images, one line each on what to take from it, and a link to the source. Group them into two or three directions if they pull apart. Open it for the user and ask what is "more like this" and what is "not this".

**Done when** the user has reacted. Rework and show again if nothing lands.

### 4. Three concepts → STOP 2
Put the references away. Pitch three ideas that differ in *idea*, beyond color and font. Each gets a name, one sentence, a quick visual of the opening screen, and how it would handle the main visitor task. At least one should come from something specific to this subject that a competitor could not reuse. Recommend one.

**Done when** the user has picked or combined. If none work, pitch new ones.

### 5. Opening screen → STOP 3
Write a short `DESIGN.md`: the idea, the rules that follow from it, colors, type, motion, what to avoid, and the facts still unconfirmed. Then build only the opening screen, working on phone and desktop. Look at your own screenshots and fix what is weak before showing it.

**Done when** the user likes it. Rework this screen until then; everything after inherits it.

### 6. Build the rest
Build section by section. After each one, run the check, look at the phone, sideways, and desktop screenshots, and fix problems before moving on. Cover the visitor's plain needs (what it is, where, when, how much, how to act) in plain words, even when the idea is playful.

If the site has several states or interactions, add `site-kit.config.mjs` as described in [CHECKS.md](CHECKS.md).

**Done when** every section exists at phone, tablet, and desktop sizes with real content.

## Review and finish

### 7. Polish
1. **Design:** read `reviewers/impeccable/ENTRY.md`, then its `reference/critique.md` and `reference/polish.md`. This copy is instructions only. Skip every launcher, engine, hook, and download step; read `DESIGN.md` directly and use your own screenshots.
2. **Motion:** if anything moves, read `reviewers/improve-animations/ENTRY.md` and follow its `review` way.
3. Compare the weakest section with the mood references for quality only.

Fix clear defects now. Save changes the user would notice as short proposals for step 9.

**Done when** every finding is fixed, proposed, or rejected with a reason.

### 8. Check
Run `node "<kit>/tools/check.mjs" <site folder or address> --full` and read [CHECKS.md](CHECKS.md) to interpret it. Look at the screenshots yourself, the way CHECKS.md describes; the script cannot tell whether something looks right. Fix failures at the cause, rerunning without `--full` until the last pass.

**Done when** nothing is left under "Fix these", and you can explain everything under "Consider these".

### 9. Hand over → STOP 4
Open the site. Tell the user, in plain words: what was built or changed, your proposals from step 7, what is unconfirmed, and what was not tested. Ask them to try it on a real phone.
