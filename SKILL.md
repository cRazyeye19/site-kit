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
- Use original, supplied, or licensed images and fonts. For work the business did not ask for, label it an unofficial concept, and hide it from search engines. Leave out its logo and other people's photos of it unless the user agrees to them after hearing the risk; then list each one, in the site's notes and at hand-over, as needing the owner's permission.
- Get a yes before publishing, spending money, creating accounts, or contacting anyone.
- Publish only a version whose `--full` check has finished, with step 8 done. If the yes comes while the check is running, say you are waiting for it. Photo swaps count as changes, since they can slow the page.
- Copy the project folder somewhere safe before a large change if it is not in git.

## Working in parallel

Use subagents and background commands where a step says so. Without them, do the same work in order.

- Subagents gather and review; you decide, edit the site, and talk to the user. Give each one the paths, the question, and what to return, since it starts without this conversation.
- The STOPs, the opening screen, and the section builds stay in order, because each depends on the one before.
- If the tools need installing, run `npm ci` in `<kit>/tools` in the background during step 1. Let it finish before using `look.mjs` or `check.mjs`.

## New site

### 1. Gather
Collect what the user has, then find what is missing: what the place or product is, who comes, what they need to do on the site, and what is true about it. Ask only about gaps you cannot fill and cannot safely assume, all in one message.

**Done when** every fact you plan to use has a source or an "unconfirmed" mark.

### 2. Research
Read [RESEARCH.md](RESEARCH.md) and follow it.

**Done when** you have the usability notes and the full set of mood references, each one really opened, its picture seen by you, each with one specific lesson.

### 3. Reference links → STOP 1
In the chat, list the mood references as direct links the user can visit, without building a page for them. For each, say which aspect you like and would bring into their site. Group them into two or three directions if they pull apart. Ask which sites they like, and which aspects of them they want in their site.

**Done when** the user has named what they want, or agreed to your picks. Offer new links if nothing lands.

### 4. Three concepts → STOP 2
Put the references away, keeping the aspects the user chose; every concept includes them, adapted rather than copied. Pitch three ideas that differ in *idea*, beyond color and font. Each gets a name, one sentence, a quick visual of the opening screen, and how it would handle the main visitor task. At least one should come from something specific to this subject that a competitor could not reuse. Recommend one. Write all three ideas yourself first, so they truly differ; subagents may then make the visuals, one each.

Make the visuals as throwaway **prototypes** and show them on one switcher page: read [CONCEPTS.md](CONCEPTS.md) and follow it.

**Done when** the user has picked or combined. If none work, pitch new ones.

### 5. Opening screen → STOP 3
Write a short `DESIGN.md`: the idea, the rules that follow from it, colors, type, motion, what to avoid, and the facts still unconfirmed. Then build only the opening screen, working on phone and desktop. Look at your own screenshots and fix what is weak before showing it.

**Done when** the user likes it. Rework this screen until then; everything after inherits it.

### 6. Build the rest
Build section by section. After each one, run the plain check from [CHECKS.md](CHECKS.md), look at the phone, sideways, and desktop screenshots, and fix problems before moving on. Cover the visitor's plain needs (what it is, where, when, how much, how to act) in plain words, even when the idea is playful.

If the site has several states or interactions, add `site-kit.config.mjs` as described there.

**Done when** every section exists at phone, tablet, and desktop sizes with real content.

## Review and finish

### 7. Polish
1. Run the plain check (step 8, without `--full`) for fresh screenshots.
2. Read [REVIEWS.md](REVIEWS.md), then run its design review and, if anything moves, its motion review as two read-only subagents at once.
3. For a new site, compare the weakest section with the mood references for quality only.

Once the reviews return, fix clear defects as REVIEWS.md describes. Save changes the user would notice as short proposals for step 9.

**Done when** every finding is fixed, proposed, or rejected with a reason.

### 8. Check
Read [CHECKS.md](CHECKS.md), then run `node "<kit>/tools/check.mjs" <site folder or address> --full` and look at the screenshots yourself, both the way it describes. Fix failures at the cause, rerunning without `--full` until the last pass.

**Done when** nothing is left under "Fix these", and you can explain everything under "Consider these".

### 9. Hand over → STOP 4
Open the site. Tell the user, in plain words: what was built or changed, your proposals from step 7, what is unconfirmed, and what was not tested. Ask them to try it on a real phone.

**Done when** the user has answered every proposal, the ones they accepted are built and checked, and their feedback is in `DESIGN.md`.
