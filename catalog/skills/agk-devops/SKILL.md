---
name: agk-devops
description: "Operate infrastructure, containers and delivery pipelines"
category: engineering
keywords: ["devops"]
---
# Operate infrastructure, containers and delivery pipelines

Map the build and runtime permissions. Pin the runtime, split build stages and use a non-root runtime user where supported. Preview infrastructure changes and separate state by environment.

## Verify the result

Compare image contents and startup health on a clean host. Run a restore exercise on a disposable stack.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/devtools.py cloudflare
~~~

Check the target environment and binding list before any deployment. Commands preview changes by default. Review them before adding --apply.
