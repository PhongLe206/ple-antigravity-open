---
name: agk-ui-styling
description: "Style accessible shadcn/ui, Radix and Tailwind components"
category: creative
keywords: ["radix","shadcn"]
---
# Style accessible shadcn/ui, Radix and Tailwind components

Read existing theme variables and primitive APIs. Map visual roles to semantic tokens. Compose states for focus, hover, pressed, disabled and error without replacing built-in keyboard behavior.

## Verify the result

Check tab order, reduced motion, dark theme, high contrast and overflowing labels. Confirm production CSS retains the required classes.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/devtools.py shadcn --arg button
~~~

Audit the generated dependencies and focus states. Commands preview changes by default. Review them before adding --apply.

From the plugin root, adjust the paths or server endpoint and inspect the tool help before running this example.

~~~sh
python scripts/studio.py brief --theme developer
~~~
