---
name: agk-docx
description: "Create, extract, edit and validate Word documents"
category: creative
keywords: ["docx"]
---
# Create, extract, edit and validate Word documents

From the plugin root run python scripts/office.py create report.docx --data report.json. Use title, paragraphs and rows. For an existing file run inspect first, then replace with --find and --with-text into a new path. Use python-docx for custom sections, tables and drawings.

## Verify the result

Inspect paragraph and table text after reopening. Render to PDF with a local office suite to check page breaks, headers and fonts. Reject replacements across complex tracked edits.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/docplus.py track in.docx --find old --replace new --output marked.docx
~~~

Review changes in Word. Only simple single-run matches in body paragraphs are supported.
