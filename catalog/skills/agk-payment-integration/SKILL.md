---
name: agk-payment-integration
description: "Integrate checkout and verified payment notifications"
category: engineering
keywords: ["payment integration"]
---
# Integrate checkout and verified payment notifications

Create orders server-side with integer minor units and a unique idempotency key. Use the provider sandbox. Verify the raw event with the provider SDK, then reconcile currency, amount, order and event identity in one transaction.

## Verify the result

Test duplicate delivery, delayed delivery and a refund. Confirm a browser redirect alone cannot mark an order paid.

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/connect.py checkout --input sandbox.json
~~~

Use sandbox checkout only. Validate signatures with polar or API key authorization with sepay. Reconcile amounts and event IDs separately.
