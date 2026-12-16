---
name: agk-mermaidjs-v11
description: "Create Mermaid v11 flow, sequence and state diagrams"
category: creative
keywords: ["mermaidjs v11"]
---
# Create Mermaid v11 flow, sequence and state diagrams

Choose the diagram type matching the question. Use stable ASCII node IDs and quoted display labels. Group related nodes and limit long edges. Keep the Mermaid source beside the export.

## Verify the result

Render with the target version in strict mode and inspect labels in both light and dark themes. Verify each transition against the source process.

## Practical checks

Use flowchart LR for data flow, sequenceDiagram for ordered requests and stateDiagram-v2 for guarded transitions. For an installed renderer preview devtools.py mermaid --arg=-i --arg chart.mmd --arg=-o --arg chart.svg. Inspect labels and endpoints after rendering.
