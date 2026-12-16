---
name: agk-context-engineering
description: "Reduce context and token consumption in long tasks"
category: engineering
keywords: ["context engineering"]
---
# Reduce context and token consumption in long tasks

Measure input by source. Keep user constraints, safety rules, pending decisions and changed paths verbatim where precise wording matters. Replace long logs with a failing command, first useful error and reproducible pointer.

## Verify the result

Replay a representative task from the summary and compare decisions and omissions with the baseline. Mark estimates as estimates.

## Practical checks

Run workspace.py context session.txt usage.json and fieldwork.py compression session.txt --compare digest.txt --query "goal,rollback". Reserve room for the final response. Preserve unresolved decisions and exact paths, then remeasure after compressing.
