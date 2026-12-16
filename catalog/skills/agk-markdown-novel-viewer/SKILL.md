---
name: agk-markdown-novel-viewer
description: "Preview long Markdown as a readable local book"
category: creative
keywords: ["markdown novel viewer"]
---
# Preview long Markdown as a readable local book

Split chapters using heading structure outside fenced blocks. Build a linked table of contents, constrain the text measure and provide accessible previous and next links. Use scripts/workspace.py reader from the plugin root to export safe offline HTML.

## Verify the result

Check Vietnamese text, focus order and chapter anchors with scripts disabled. Do not enable raw HTML from unknown manuscripts.

From the plugin root, adjust the paths or server endpoint and inspect the tool help before running this example.

~~~sh
python scripts/reader.py chapter1.md chapter2.md
~~~
