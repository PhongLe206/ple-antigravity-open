---
name: agk-backend-development
description: "Build REST API endpoints, NestJS services and JWT auth"
category: engineering
keywords: ["backend development"]
---
# Build REST API endpoints, NestJS services and JWT auth

Specify status codes and error bodies before adding a handler. Validate at the transport boundary, authorize the object under the current principal and keep writes inside a transaction. Set timeouts on remote calls.

## Verify the result

Test unauthorized requests, a duplicate submission and rollback on a failed dependency. Document idempotency and pagination.

## Practical checks

For Node handlers verify rejected promises reach one error middleware. For Python check validation at the ASGI boundary and isolate blocking I/O from the event loop. For Go propagate context cancellation into the database driver. Return the same documented error envelope on every supported stack.
