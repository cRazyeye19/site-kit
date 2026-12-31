# Concept prototypes

Adapted from Matt Pocock's `prototype` skill ([license](LICENSE-prototype)).

A concept visual is a **prototype**: throwaway code that answers one question, "which idea should this site be?"

## Make three
- **Structurally different.** Each has its own layout, content order, and main action. If two could swap colors and pass for each other, redo one, naming the layout it must avoid.
- **Independent.** Each is one self-contained HTML file with its own styles, so it is free to throw out the others' layout.
- **Same facts.** All three use the same real content, so the user compares ideas and not wording.
- **Quick.** Opening screen only, readable on phone and desktop. Save polish and checks for the real build.

## Show them on the switcher
1. Put the files in `<site folder>/.site-kit/concepts/` as `a.html`, `b.html`, and `c.html`.
2. Copy `<kit>/tools/switcher.html` there as `index.html` and fill in the three names at the top of its script.
3. Look at each concept through the switcher yourself, then open `index.html` for the user.

The arrows on the bar and the ← → keys flip between concepts, and `?variant=B` opens a given one. The bar covers a little of the bottom edge, so keep key content clear of it.

Invite mixing: "the header from B with the photos from C" is often the real answer.

## After the pick
Write the choice and the reason in `DESIGN.md`. Then build the opening screen fresh, using the winner as a picture to work from, since its code was written to be thrown away. Leave the concepts where they are as a record, add `.site-kit/` to the site's `.gitignore`, and leave that folder out when publishing.
