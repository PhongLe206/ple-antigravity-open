---
name: agk-skill-creator
description: "Create, evaluate and refine a reusable skill"
category: engineering
keywords: ["skill creator"]
---
# Create, evaluate and refine a reusable skill

Define a bounded task and examples that should and should not trigger it. Write SKILL.md with a name matching its directory and a concise description. Run scripts/run_eval.py with --eval-set assets/sample-eval-set.json --skill-path . --mode local --output scores.json from this directory using your own labeled examples.

## Verify the result

Review false positives and missed prompts, then compare on held-out examples. Use scripts/run_loop.py with --results-dir to save proposals separately from source.
