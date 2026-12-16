---
name: agk-agent-browser
description: "Navigate a site and verify a browser task"
category: engineering
keywords: ["agent browser"]
---
# Navigate a site and verify a browser task

Identify the tab, session and target record. Read the accessibility tree and prefer labels over coordinates. After each navigation reacquire the controls. Pause on a sign-in challenge or an action outside the request.

## Verify the result

Confirm the final URL, visible record name and saved state by reopening the page. Mask account identifiers in captures.

## Practical checks

For a local browser check, capture a baseline with studio.py capture page.html --output before. Reopen the same viewport after the fix. Use semantic target names in the connected automation driver. Distinguish navigation from a successful save by reading the destination record.
