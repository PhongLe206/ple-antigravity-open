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
