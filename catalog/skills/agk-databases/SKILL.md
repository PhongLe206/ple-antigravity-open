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

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/devtools.py pg-backup --database sample --path sample.dump
~~~

Use pg or mongo commands for backup, stats, restore and migration. Preview commands and rehearse recovery in a disposable database before operating on real data. Commands preview changes by default. Review them before adding --apply.
