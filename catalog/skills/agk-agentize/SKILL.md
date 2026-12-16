---
name: agk-agentize
description: "Expose existing application logic as a CLI or an agent tool"
category: engineering
keywords: ["agentize"]
---
# Expose existing application logic as a CLI or an agent tool

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/author.py agentize ./project --function app:handle
~~~

Map one public function to a single JSON input and JSON output. Keep authentication and validation in the application. Generate the wrapper for a trusted Python callable and test it on stdin, including malformed input and failures. For another runtime use its argument parser and preserve the contract. Document exit codes and publish a tool schema only after testing.
