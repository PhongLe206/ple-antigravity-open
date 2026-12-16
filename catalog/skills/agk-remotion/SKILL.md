---
name: agk-remotion
description: "Render a React composition with Remotion"
category: creative
keywords: ["remotion"]
---
# Render a React composition with Remotion

Define a typed input schema and calculate frame counts from duration and fps. Compose sequences with explicit offsets. Derive motion from the current frame and preload fonts and media.

## Verify the result

Render sample frames at every cut, compare timing with the audio track and verify the exported resolution, fps and duration.

## Practical checks

Convert duration to integer frames, derive animation from the current frame and avoid nondeterministic timers. Render a still before and after each transition and verify audio continuity and frame count on the exported video.
