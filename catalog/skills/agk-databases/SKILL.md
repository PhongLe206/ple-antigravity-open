---
name: agk-databases
description: "Design PostgreSQL schema, migrations and indexes"
category: engineering
keywords: ["postgresql","migration","schema"]
---
# Design PostgreSQL schema, migrations and indexes

Estimate row counts and write frequency. Define keys, constraints and query patterns. Stage additive changes and backfill in bounded batches. Keep a recoverable snapshot before changing persistent data.

## Verify the result

Compare query plans on representative data and restore the snapshot into a disposable database. Validate counts, nulls and key uniqueness.
