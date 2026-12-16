---
name: agk-predict
description: "Review a proposed change through five expert perspectives"
category: engineering
keywords: ["predict"]
---
# Review a proposed change through five expert perspectives

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/flow.py predict --goal "Change the API"
~~~

Collect independent product, architecture, security, quality and operations reviews. Have each challenge one assumption from another review. Record votes and reasons in JSON. Add --responses votes.json to aggregate. Resolve vetoes and report unanswered questions before implementation.
