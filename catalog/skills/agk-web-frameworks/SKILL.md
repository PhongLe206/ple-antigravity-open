---
name: agk-web-frameworks
description: "Set up Next.js, server rendering or a monorepo"
category: engineering
keywords: ["web frameworks"]
---
# Set up Next.js, server rendering or a monorepo

Inspect the workspace manifest, routing model and deployment runtime. Place server-only data access behind the server boundary and define explicit caching and invalidation behavior.

## Verify the result

Run a production build, navigate directly to a nested route and verify hydration, cache refresh and error fallback.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/devtools.py next --arg demo
~~~

Run turbo in an isolated checkout before migrating a monorepo. Commands preview changes by default. Review them before adding --apply.
