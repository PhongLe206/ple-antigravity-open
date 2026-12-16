---
name: agk-react-best-practices
description: "Optimize React performance and bundle size"
category: engineering
keywords: ["bundle","optimization"]
---
# Optimize React performance and bundle size

Measure a slow interaction with the profiler and inspect its dependency graph. Reduce repeated requests, narrow state subscriptions and split expensive routes. Memoize only measured hot spots.

## Verify the result

Compare equivalent production builds and interaction traces. Verify focus, hydration and state preservation.

## Practical checks

Compare server and client boundaries before introducing memoization. Start independent reads concurrently, defer nonessential bundles and avoid high-frequency updates in shared context. Measure the same representative interaction in production builds.
