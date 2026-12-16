---
name: agk-web-testing
description: "Run Playwright web tests, visual regression and a11y checks"
category: engineering
keywords: ["web testing"]
---
# Run Playwright web tests, visual regression and a11y checks

Start an isolated app fixture, seed deterministic data and use role-based locators. Test primary flows with keyboard and pointer at desktop and mobile breakpoints. Stabilize fonts and animation before screenshots.

## Verify the result

Compare traces and snapshots, record browser and viewport and review visual changes before accepting a new baseline.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/devtools.py test-report --path report.json
~~~

Use the Playwright JSON reporter. Inspect flaky retries and traces before changing baselines. Commands preview changes by default. Review them before adding --apply.

From the plugin root, adjust the paths or server endpoint and inspect the tool help before running this example.

~~~sh
python scripts/devtools.py playwright
~~~
