---
name: agk-git
description: "Inspect changes and create a focused commit"
category: engineering
keywords: ["git"]
---
# Inspect changes and create a focused commit

Check the branch, status and staged diff. Separate pre-existing user changes. Stage named paths or selected hunks only. Check whitespace, generated files and accidental credentials.

## Verify the result

Compare the resulting tree and author with the intended change. Report the commit ID and any unstaged work.

## Practical checks

Read git status --short --branch and git diff --cached --check. For a requested push confirm the remote destination and upstream. Read checks against the exact SHA and verify the merge target before integrating an approved PR.
