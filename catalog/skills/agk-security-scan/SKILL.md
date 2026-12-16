---
name: agk-security-scan
description: "Audit local code for OWASP risks and exposed secrets"
category: engineering
keywords: ["owasp","hardcoded"]
---
# Audit local code for OWASP risks and exposed secrets

Restrict the review to authorized project files. Run existing static checks and dependency audits, then inspect flagged code for missing validation or authorization. Redact secret values in all output.

## Verify the result

Report path, severity, confidence and fix. Verify the remediation through a local regression check and rescan.

## Practical checks

Run approved dependency checks against lock files and review local secret scanner findings without printing values. Classify true positives by reachable component and data exposure. Record the fixed version or mitigation and rerun the checks.
