---
name: agk-html-video
description: "Compose a deterministic HTML animation for export"
category: creative
keywords: ["html video"]
---
# Compose a deterministic HTML animation for export

Set a fixed stage, duration and frame rate. Drive all transitions from a single seekable clock. Wait for fonts and assets before capturing frames. Encode the frame sequence with FFmpeg.

## Verify the result

Inspect the first, midpoint, transition and final frames. Check duration and audio sync in the encoded output.

## Practical checks

Set a deterministic timeline and render at a fixed viewport. For a 30 fps project save zero-padded frame numbers and run ffmpeg -framerate 30 -i frame-%06d.png -pix_fmt yuv420p preview.mp4. Check the number of frames against the expected duration.
