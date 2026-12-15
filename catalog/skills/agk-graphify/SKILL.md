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
