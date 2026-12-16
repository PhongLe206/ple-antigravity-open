---
name: agk-watzup
description: "Summarize branch progress, worktrees and unfinished plans"
category: engineering
keywords: ["watzup"]
---
# Summarize branch progress, worktrees and unfinished plans

Read git status, recent log, worktree list and agk plan status. Group work by branch and flag uncommitted changes, stalled phases and diverged histories.

## Verify the result

Link each claim to a commit or plan item. List the next concrete step for each active branch without modifying files.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/flow.py handoff
~~~

Rank unresolved conflicts and failing builds ahead of unfinished tasks. Identify owner and next action.
