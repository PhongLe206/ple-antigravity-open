---
name: agk-scout
description: "Search repository modules and discover files quickly"
category: engineering
keywords: ["scout"]
---
# Search repository modules and discover files quickly

Use tracked paths, manifests and entry points to narrow the search. Follow symbol references to the implementation and nearby tests. Respect ignored directories and sensitive files.

## Verify the result

Return a ranked list of files with line numbers, a short dependency path and gaps requiring further inspection.

## Practical checks

Partition a large repository by ownership and entry point. Collect path, symbol, likely consumers and test locations for each part. For authorized parallel work avoid overlapping scans. Deduplicate results by normalized file path and revision.
