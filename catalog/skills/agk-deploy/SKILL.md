---
name: agk-deploy
description: "Prepare a service deployment and recovery plan"
category: engineering
keywords: ["deploy"]
---
# Prepare a service deployment and recovery plan

Read the deployment manifest, health endpoint and secrets references. Build an immutable artifact and exercise it in staging. Choose a small rollout group and predefine abort thresholds.

## Verify the result

Compare error rate and latency with baseline before expansion. Record deployed digest, rollback target and verification result.

## Practical checks

Detect deployment targets from manifests and existing CI, prioritizing explicit user settings. For a Workers project inspect devtools.py cloudflare. For containers verify entrypoint, listening port and health check. Record rollback digest before an authorized promotion.
