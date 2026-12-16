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

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/devtools.py worktree-list
~~~

Use worktree-add with --path and --arg BRANCH. Inspect status and preserve local changes before worktree-remove. Commands preview changes by default. Review them before adding --apply.
