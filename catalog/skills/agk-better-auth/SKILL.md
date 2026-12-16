---
name: agk-better-auth
description: "Configure Better Auth sessions and providers"
category: engineering
keywords: ["better auth"]
---
# Configure Better Auth sessions and providers

Inspect the framework adapter, database driver and installed versions. Map callback origins for each environment. Keep provider credentials in the host secret store and review generated migrations before applying.

## Verify the result

Run the provider sandbox through sign-in, expired session, explicit revocation and sign-out. Ensure server routes enforce ownership.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/devtools.py auth
~~~

Inspect generated schema changes and verify migration compatibility. Commands preview changes by default. Review them before adding --apply.
