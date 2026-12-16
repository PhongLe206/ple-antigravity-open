---
name: agk-plan
description: "Plan implementation phases, architecture and a roadmap"
category: engineering
keywords: ["roadmap","phases"]
---
# Plan implementation phases, architecture and a roadmap

Identify the deliverable and constraints. Split the work into verifiable milestones ordered by dependency. Use agk plan create with a title and comma-separated phases, then assign each phase an owner and acceptance check.

## Verify the result

Use agk plan status to reconcile completed phases with evidence. Mark blocked work explicitly and record the next decision.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/flow.py start --route plan --goal "Plan feature"
~~~

Reconcile milestones with agk plan status and attach verification criteria to each deliverable.
