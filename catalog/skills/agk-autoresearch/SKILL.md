---
name: agk-autoresearch
description: "Run a bounded series of experiments"
category: engineering
keywords: ["autoresearch"]
---
# Run a bounded series of experiments

Choose a fixed dataset, objective, clock budget and one guardrail metric. Record a baseline with seed and machine details. Change one parameter per run, preserving raw observations outside version control.

## Verify the result

Repeat the best result on held-out input. Report dispersion and roll back changes that violate the guardrail.
