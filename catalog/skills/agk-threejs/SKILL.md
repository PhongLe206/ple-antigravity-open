---
name: agk-threejs
description: "Build an interactive Three.js scene"
category: creative
keywords: ["threejs"]
---
# Build an interactive Three.js scene

Set consistent world units, camera bounds, lighting and color management. Start with proxy geometry, then load optimized model assets. Bound pixel ratio and dispose geometry, textures and event listeners on teardown.

## Verify the result

Test resize, pointer picking, keyboard alternatives and device loss. Record draw calls and frame time before and after optimization.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/studio.py search --subject instancing
~~~

Use the returned API notes as a starting point. Verify resource lifecycle and measure draw calls.
