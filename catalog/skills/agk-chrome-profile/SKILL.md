---
name: agk-chrome-profile
description: "Manage isolated browser profiles for QA"
category: engineering
keywords: ["chrome profile"]
---
# Manage isolated browser profiles for QA

Choose a disposable data directory outside the real browser profile. Launch the test browser via its supported user data option. Keep cookies and login material out of exports.

## Verify the result

Verify two profiles retain distinct preferences, then close the process before recycling a test directory.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/devtools.py chrome --path ./browser-data
~~~

Set CHROME_BIN. Keep dedicated QA profiles isolated from existing personal sessions. Commands preview changes by default. Review them before adding --apply.
