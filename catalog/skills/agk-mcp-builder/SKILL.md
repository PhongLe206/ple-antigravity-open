---
name: agk-mcp-builder
description: "Design and test a Model Context Protocol service"
category: engineering
keywords: ["mcp builder"]
---
# Design and test a Model Context Protocol service

Choose stdio or HTTP for the host. Declare a small tool with validated JSON input and bounded output. Keep diagnostic logs separate from protocol messages and return structured errors.

## Verify the result

Initialize a client, list tools, call the read-only example and reject malformed arguments. Verify the transport shuts down cleanly.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/connect.py mcp --server SERVER
~~~

Inspect the tool list before running test cases. Check successful output and rejection of invalid input.
