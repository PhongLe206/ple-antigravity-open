---
name: agk-vibe
description: "Coordinate a full worktree, implementation, CI and PR pipeline"
category: engineering
keywords: ["pipeline","worktree","cook","test","ship","merge","full pipeline","end-to-end workflow","automate delivery","continuous delivery"]
---
# Coordinate a full worktree, implementation, CI and PR pipeline

Isolate the change in a worktree, agree on acceptance examples and implement one thin slice. Run local tests and inspect the complete diff. Push only authorized changes and track CI for that SHA.

## Verify the result

Summarize check results, approval state and release readiness. Keep rollback instructions with the handoff.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/flow.py start --route vibe --goal "Resolve issue"
~~~

Include issue ID and acceptance criteria. Capture the checkout revision, branch and test output. Record the pull request URL, checks and rollout result before closing the release step.
