---
name: agk-loop
description: "Optimize candidates with repeated measurements or repeat a bounded check"
category: engineering
keywords: ["loop"]
---
# Optimize candidates with repeated measurements or repeat a bounded check

Set a deadline, interval, maximum attempts and observable success criterion. Persist a cursor after each completed unit. Retry transient failures with backoff and never blindly repeat a write.

## Verify the result

Simulate success, timeout and interruption. Return the last observation, elapsed time and any pending unit.

## Practical checks

For optimization run experiment.py params.json scores.json --repeats 5 --seconds 120 --apply --runner python evaluate.py. Supply a candidate array. The evaluator reads params and seed from stdin and returns JSON with score. Lower is better unless --maximize is set. Keep the original baseline for comparison.
