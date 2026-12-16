---
name: agk-project-organization
description: "Organize a codebase and its supporting files"
category: engineering
keywords: ["project organization"]
---
# Organize a codebase and its supporting files

Inventory imports, entry points, generated files and build paths. Group by ownership. Prepare an old-to-new path map and migrate one group at a time using history-preserving moves.

## Verify the result

Run builds, tests and link checks after each group. Check case-sensitive paths and paths with spaces.

## Practical checks

Before changing layout use workspace.py graph . imports.mmd. Move one module boundary, update imports and compare graph edges. Verify case sensitivity, package exports and deployment include rules from a clean checkout.
