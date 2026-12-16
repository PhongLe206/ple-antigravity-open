---
name: agk-shopify
description: "Build a Shopify theme or app feature"
category: engineering
keywords: ["shopify"]
---
# Build a Shopify theme or app feature

Select a development store, inspect the theme or app manifest and request only needed scopes. Implement using the pinned API version and platform preview tools.

## Verify the result

Test empty inventory, multiple currencies, locale fallback and sandbox checkout. Capture the preview URL before an approved publication.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/devtools.py shopify
~~~

Choose a development organization and avoid production stores. Commands preview changes by default. Review them before adding --apply.
