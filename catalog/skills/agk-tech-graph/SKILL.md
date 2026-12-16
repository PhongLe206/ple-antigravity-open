---
name: agk-tech-graph
description: "Draw a technical architecture or dependency graph"
category: creative
keywords: ["tech graph"]
---
# Draw a technical architecture or dependency graph

Collect verified nodes and classify edges as calls, data transfer or ownership. Use scripts/workspace.py graph on the project for a local import graph. Group related nodes and annotate boundaries and protocols.

## Verify the result

Inspect each edge in a representative critical path and export a legible SVG or Mermaid source with a legend.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/studio.py diagram graph.svg --output images
~~~

Check SVG structure first and compare the PNG with the source.
