---
name: agk-review-pr
description: "Review a pull request for quality and security"
category: engineering
keywords: ["pull request"]
---
# Review a pull request for quality and security

Read the PR intent, merge base, checks and changed contracts. Trace one success path and one rejected input through the patch. Identify compatibility and rollout risks.

## Verify the result

Prepare actionable review comments anchored to changed lines. Verify each with a small reproduction before posting when authorized.

## Practical checks

Search earlier PR titles, issue IDs and the affected symbol before concluding the change is novel. Check whether an existing implementation covers the requirement. Review rollout cost and compatibility along with correctness.
