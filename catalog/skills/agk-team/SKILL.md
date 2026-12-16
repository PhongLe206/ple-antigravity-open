---
name: agk-team
description: "Orchestrate parallel agent teams for research or implementation"
category: engineering
keywords: ["orchestrate","parallel"]
---
# Orchestrate parallel agent teams for research or implementation

Split the goal by independent outputs. Define ownership boundaries, shared interfaces and a merge order. Use available workers only when delegation is authorized, otherwise process the same units sequentially.

## Verify the result

Check each output against the contract, reconcile conflicts in one integration pass and run cross-component tests.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/flow.py assign --owner reviewer --evidence "Review scope"
~~~

Use separate state paths for concurrent streams. Coordinate disjoint ownership and review the merged result.
