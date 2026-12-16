---
name: agk-scenario
description: "Generate an edge case matrix across risk dimensions"
category: engineering
keywords: ["scenario"]
---
# Generate an edge case matrix across risk dimensions

Model valid states, transitions and resource limits. Cross input boundaries with permissions, timing and dependency availability. Use pairwise selection to limit duplication.

## Verify the result

Give each case preconditions, action, observable result and cleanup. Ensure every high-impact transition has a negative case.

## Practical checks

Cross valid and invalid identity with zero, one and many records, then vary timing across slow requests, duplicates and cancellation. Include a recovery assertion per high-risk workflow and note any dimensions omitted.
