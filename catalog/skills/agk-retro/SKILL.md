---
name: agk-retro
description: "Facilitate a retrospective from project evidence"
category: engineering
keywords: ["retro"]
---
# Facilitate a retrospective from project evidence

Collect the timeline, milestones and rework from the selected period. Ask what helped, what slowed delivery and which assumptions changed. Keep observations factual and blameless.

## Verify the result

Choose at most three changes with owners, a measurable outcome and a follow-up date.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/flow.py retro --days 14
~~~

Group commits by milestone, identify repeated rework and compare with the previous period.
