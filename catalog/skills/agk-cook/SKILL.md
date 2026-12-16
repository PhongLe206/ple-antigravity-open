---
name: agk-cook
description: "Implement a feature or refactor an existing workflow"
category: engineering
keywords: ["cook"]
---
# Implement a feature or refactor an existing workflow

Turn the request into a user-visible acceptance case. Trace the shortest path from input to storage and output. Add a failing check, implement the smallest complete slice and keep adjacent contracts stable.

## Verify the result

Run the new check and adjacent tests, inspect the diff for unrelated files and explain how to verify the result.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/flow.py start --route cook --goal "Implement request"
~~~

Inspect assumptions and record a plan. Complete one change and its regression case. Pause for plan and review decisions. Carry open risks into the handoff.
