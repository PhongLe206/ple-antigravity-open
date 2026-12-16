---
name: agk-pptx
description: "Build and edit PowerPoint slides and inspect slide order"
category: creative
keywords: ["pptx"]
---
# Build and edit PowerPoint slides and inspect slide order

Run python scripts/office.py create deck.pptx --data deck.json from the plugin root with slides containing title and bullets. Use inspect to inventory text, replace for targeted edits and reorder with --pages for a new sequence. Use python-pptx for editable shapes, tables and charts.

## Verify the result

Reopen the output, compare titles by slide and render a PDF preview for overlaps, font fallback and clipped content. Keep originals for unsupported object types.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/docplus.py slides outline.html --output talk.pptx
~~~

Use h1 or h2 as slide breaks and p or li as content. Render thumbnails to inspect text flow.
