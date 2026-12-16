---
name: agk-excalidraw
description: "Create an editable Excalidraw diagram"
category: creative
keywords: ["excalidraw"]
---
# Create an editable Excalidraw diagram

Map concepts to labeled shapes in a grid. Give each element a stable ID and bind connectors to their endpoints. Save the scene as Excalidraw JSON and retain text as editable elements.

## Verify the result

Reopen the scene, move one connected node and check that edges follow. Review exported SVG for clipped labels and crossed connectors.

From the plugin root, adjust the paths or server endpoint and inspect the tool help before running this example.

~~~sh
python scripts/studio.py diagram exported.svg --output png
~~~
