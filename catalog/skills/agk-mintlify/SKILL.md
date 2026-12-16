---
name: agk-mintlify
description: "Maintain Mintlify MDX navigation, docs.json and OpenAPI pages"
category: engineering
keywords: ["mintlify"]
---
# Maintain Mintlify MDX navigation, docs.json and OpenAPI pages

Map the docs tree to navigation groups. Check frontmatter, unique routes and operation IDs. Keep examples consistent with the API schema and use relative links for local pages.

## Verify the result

Preview the changed routes including narrow screens, validate internal links and ensure generated API examples use the selected version.

## Practical checks

Check that each navigation entry maps to exactly one page and every API example references a valid operation. Compare changed routes against the prior tree. Preserve redirects for renamed pages and run a link checker on the generated site.
