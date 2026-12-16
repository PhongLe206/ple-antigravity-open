---
name: agk-debug
description: "Trace a failure, async stack or memory leak with DevTools"
category: engineering
keywords: ["trace","devtools","leak","root cause"]
---
# Trace a failure, async stack or memory leak with DevTools

Record a minimal reproduction and environment. Compare a failing run with a known good run. Instrument the first divergent boundary with sanitized inputs, timings and outcomes.

## Verify the result

Disprove a competing explanation and repeat after the fix. For leaks, compare retained objects after repeated idle cycles.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/devtools.py polluter --path cases.json --arg RUNNER
~~~

Compare a clean target run with each candidate followed by the target in one test process. Commands preview changes by default. Review them before adding --apply.
