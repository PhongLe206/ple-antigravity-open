---
name: agk-repomix
description: "Pack a repository into an XML snapshot with Repomix"
category: engineering
keywords: ["repomix"]
---
# Pack a repository into an XML snapshot with Repomix

Build an allowlist from tracked text files. Exclude credentials, personal data, dependency trees and generated content. Run the installed Repomix CLI locally with XML output and a size limit.

## Verify the result

Parse the result, count included paths and scan for sensitive material before any transfer. Report omitted paths and reasons.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/devtools.py repomix
~~~

Run per project with explicit exclusion patterns and review output before sharing. Commands preview changes by default. Review them before adding --apply.
