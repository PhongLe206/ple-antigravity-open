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
