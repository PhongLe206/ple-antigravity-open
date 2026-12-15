---
name: agk-worktree
description: "Manage isolated Git working trees"
category: engineering
keywords: ["worktree"]
---
# Manage isolated Git working trees

Inspect git worktree list --porcelain and status. Select a non-overlapping destination and base commit. Add the requested branch with git worktree add and initialize its local dependencies.

## Verify the result

Confirm the new directory, HEAD and clean index. Before removal verify the work is preserved and avoid force removal.
