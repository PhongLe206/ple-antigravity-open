---
name: agk-shader
description: "Implement and profile a GPU shader"
category: creative
keywords: ["shader"]
---
# Implement and profile a GPU shader

Choose the shading language supported by the target. Sketch coordinate spaces, uniform meanings and texture formats. Start with a diagnostic color output, then add each lighting or distortion term separately.

## Verify the result

Check compilation logs, aspect ratio, edge sampling, time continuity and fallback precision. Measure frame time at target resolution.

## Practical checks

For a signed circle distance use length(uv-center)-radius. Correct uv for aspect ratio before evaluation. Use smoothstep over a positive edge width for antialiasing and compare still frames at multiple resolutions.
