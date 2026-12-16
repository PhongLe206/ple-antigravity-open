---
name: agk-test
description: "Run unit, integration and end-to-end tests and measure coverage"
category: engineering
keywords: ["test"]
---
# Run unit, integration and end-to-end tests and measure coverage

Identify the supported runner and pin the environment. Start with the smallest relevant test, then run affected suites using isolated fixtures. Record exit codes and skipped cases.

## Verify the result

Confirm the regression fails before and passes after the change. Re-run flaky checks independently and state untested conditions.

## Practical checks

Use devtools.py test-report --path report.json to inspect a Playwright JSON report. For an order-dependent failure try polluter with a runner that accepts two test names in order. Isolate each repetition and preserve the original failing fixture.
