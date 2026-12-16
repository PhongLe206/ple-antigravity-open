---
name: agk-ship
description: "Prepare a commit, PR, merge and release"
category: engineering
keywords: ["merge","commit"]
---
# Prepare a commit, PR, merge and release

Confirm the target branch and release contents. Run tests on the exact revision, review the diff and write release notes including migration steps. Use the approved merge strategy and wait for required checks.

## Verify the result

Verify the remote commit and artifact checksums. Record the previous version and a rollback procedure.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/flow.py start --route ship --goal "Release candidate"
~~~

Compare with the target branch, resolve conflicts and rerun CI on the merged tree. Record review, journal, tag and rollback target. Publishing requires separate authorization.
