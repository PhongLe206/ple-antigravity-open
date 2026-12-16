---
name: agk-code-review
description: "Review a pending diff for regressions and missing coverage"
category: engineering
keywords: ["pending diff","regressions"]
---
# Review a pending diff for regressions and missing coverage

Read the diff against its merge base. Trace changes to callers, state transitions and migration code. For each defect identify a specific input, expected output and actual outcome.

## Verify the result

Return findings in severity order with a file and line, reproduction and minimal regression test. State residual risks when no defect is demonstrated.

## Practical checks

Choose an input mode. For staged files run git diff --cached. For local edits read git diff and git status --short. For a branch review compare its merge base with the target. Include new files and separate accidental formatting from behavior changes.
