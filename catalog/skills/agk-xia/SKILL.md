---
name: agk-xia
description: "Compare and port a feature between codebases"
category: engineering
keywords: ["xia"]
---
# Compare and port a feature between codebases

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/flow.py compare --source ../upstream --goal FeatureName
~~~

Use a trusted local checkout of the source revision. Trace the source and target APIs, tests, dependencies and permission boundaries. Choose compare, adapt or reimplement. Check redistribution rights before reusing code. Write behavioral tests at the target boundary, implement in the target stack and compare results on the same fixtures.
