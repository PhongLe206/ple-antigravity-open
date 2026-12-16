---
name: agk-pdf
description: "Create and inspect PDF pages, merge files, fill forms and export images"
category: creative
keywords: ["pdf"]
---
# Create and inspect PDF pages, merge files, fill forms and export images

From the plugin root use python scripts/office.py inspect input.pdf. Use create with --data, split with --pages, merge with additional inputs, fill with a JSON map or render with an output folder. Supply a Unicode TTF via --font for multilingual creation.

## Verify the result

Check page count, extracted text, form values and raster previews. Use local OCR for scans. Avoid editing digitally signed originals.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/docplus.py fields form.pdf
~~~

Check each rectangle against the page and raster preview. Use tables with pdfplumber for text-based tables.
