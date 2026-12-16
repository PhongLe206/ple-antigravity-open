---
name: agk-gkg
description: "Query a code knowledge graph for dependency impact"
category: engineering
keywords: ["gkg"]
---
# Query a code knowledge graph for dependency impact

Identify a symbol by module and signature. Traverse callers and dependents to a bounded depth, separating runtime and test edges. Mark dynamic dispatch as uncertain.

## Verify the result

Open representative call sites and confirm graph freshness against the current revision. List concrete consumers to test.

## Practical checks

For indexed repositories use the available language service for definitions, references and callers. For a local approximation run knowledge.py map.db --files app.py notes.md and query symbols with knowledge.py map.db --query NAME. Verify approximate edges in source.
