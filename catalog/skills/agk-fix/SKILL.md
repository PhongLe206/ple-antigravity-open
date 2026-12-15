---
name: agk-fix
description: "Fix a type error, lint issue or runtime build failure"
category: engineering
keywords: ["runtime failure","lint"]
---
# Fix a type error, lint issue or runtime build failure

Reproduce with the same lock file and flags as CI. Work from the earliest actionable diagnostic. Change the responsible code or configuration and preserve error handling.

## Verify the result

Re-run the original failing command without suppressing diagnostics. Test the nearest unaffected caller and an invalid input.
