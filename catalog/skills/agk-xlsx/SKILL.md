---
name: agk-xlsx
description: "Create and inspect Excel workbooks, edit cells and recalculate formulas"
category: creative
keywords: ["xlsx"]
---
# Create and inspect Excel workbooks, edit cells and recalculate formulas

From the plugin root run python scripts/office.py create data.xlsx --data rows.json with a rows array. Use inspect to review worksheets and patch with a JSON mapping of sheet to cell values. Use recalc with a local LibreOffice install for trusted workbooks.

## Verify the result

Read formulas and cached values separately. Check totals, blanks, dates and number formats. Prevent untrusted text from becoming active formulas.
