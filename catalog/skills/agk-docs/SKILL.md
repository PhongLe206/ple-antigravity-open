---
name: agk-docs
description: "Update project documentation and resolve inconsistencies"
category: engineering
keywords: ["docs"]
---
# Update project documentation and resolve inconsistencies

List affected entry points, configuration defaults and public examples. Run the documented commands on a clean fixture. Update the canonical guide first and link to it from shorter pages.

## Verify the result

Check local links, examples and version labels. Remove obsolete instructions only after confirming their replacement.

## Practical checks

Inventory guides with workspace.py index . docs-index.txt. For initial documentation prioritize setup, runtime data flow and operational recovery. When updating, version breaking changes and test all modified snippets on a fresh checkout.
