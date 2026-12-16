---
name: agk-ai-artist
description: "Prepare a visual brief and generate original artwork"
category: creative
keywords: ["ai artist"]
---
# Prepare a visual brief and generate original artwork

Specify subject, framing, lighting, palette, aspect ratio and constraints on text. Use an authorized image generator and keep a record of the selected input and output parameters.

## Verify the result

Review composition at thumbnail size and inspect typography and edges at full resolution. Deliver a named export and note any unresolved artifacts.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/studio.py brief --shot product --theme retail --subject "Watch"
~~~

Compare at least two framing options. Pass the selected prompt to the connected image service.
