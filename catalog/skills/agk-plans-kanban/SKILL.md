---
name: agk-plans-kanban
description: "Visualize project plans and phase status"
category: engineering
keywords: ["plans kanban"]
---
# Visualize project plans and phase status

Locate the active plan directory and read its phase files. Group work by pending, active, blocked and complete. Surface missing owners and work-in-progress limits. Generate a dashboard via agk dashboard --export plans.html.

## Verify the result

Reconcile card totals with agk plan status. Verify an updated checkbox survives reload and retains its links.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/flow.py board
~~~

Read blocked work before starting pending items. Compare against the project plan.
