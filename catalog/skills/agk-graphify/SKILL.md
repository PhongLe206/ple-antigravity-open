---
name: agk-graphify
description: "Build a navigable map of source files and imports"
category: engineering
keywords: ["graphify"]
---
# Build a navigable map of source files and imports

Start with tracked source paths and ignore generated output. Extract imports, resolve relative paths and store each edge with file and line. Group cycles before laying out layers.

## Verify the result

Check node counts, unresolved imports and a sample cycle against the source. Export a small diagram and a machine-readable edge list.

## Practical checks

Use knowledge.py map.db --files notes.md app.py diagram.txt to index approved text. Query with knowledge.py map.db --query SYMBOL. Include extracted transcripts or captions with page numbers when indexing other media. Verify every inferred relationship.
