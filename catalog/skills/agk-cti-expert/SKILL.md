---
name: agk-cti-expert
description: "Write a defensive cyber threat intelligence brief"
category: creative
keywords: ["cti expert"]
---
# Write a defensive cyber threat intelligence brief

Start with the authorized incident timeline and trusted advisories. Normalize timestamps, separate confirmed observations from hypotheses and classify confidence. Remove identifiers unrelated to defensive action.

## Verify the result

Describe affected business processes, remediation priorities and gaps. Export the brief with the document tool using a source list and dates.

From the plugin root, adjust the paths or server endpoint and inspect the tool help before running this example.

~~~sh
python scripts/report.py reviewed.json brief.docx
~~~
