---
name: agk-docs-seeker
description: "Locate a library API reference using llms.txt or Context7"
category: engineering
keywords: ["llms.txt","context7"]
---
# Locate a library API reference using llms.txt or Context7

Identify the installed package version and canonical publisher. Resolve its documentation index and retrieve only pages covering the requested symbols. Check release notes for version-specific changes.

## Verify the result

Quote signatures accurately, link to the matching release and run a minimal example. Flag any mismatch with the installed version.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/connect.py docs --url https://example.org/llms.txt
~~~

Save the trusted index locally and filter links with fieldwork.py docs.
