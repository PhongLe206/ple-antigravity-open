---
name: agk-media-processing
description: "Convert, resize, crop and optimize local media"
category: creative
keywords: ["media processing"]
---
# Convert, resize, crop and optimize local media

Record input dimensions, codec, frame rate and orientation. For images use scripts/workspace.py resize with --width. For video inspect with ffprobe and encode a short sample with FFmpeg before processing the full set.

## Verify the result

Reopen each result, verify aspect ratio and duration, compare quality and file size and keep originals intact.
