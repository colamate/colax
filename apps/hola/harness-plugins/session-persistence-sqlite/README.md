# @colax/session-persistence-sqlite

SQLite-backed implementation of the Harness `SessionPersistence` service for Hola desktop local mode.
It replaces the shipped JSONL backend (and the MySQL backend in cloud mode) with an append-only log stored in
the application's local SQLite database.

## What it stores

| Table                | Content                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| `dsh_sessions`       | one row per session: validated header JSON, inherited prefix, event count, revision, write lease |
| `dsh_session_events` | append-only log: `(session_id, seq)` primary key, full event JSON                                |

The plugin creates both tables on mount (`CREATE TABLE IF NOT EXISTS`) with WAL mode, foreign keys and a
5s busy timeout. Storage is single-process; commits run inside a synchronous `BEGIN IMMEDIATE` transaction.

## Contract parity

- contiguous seqs from `0`, fail-closed reads, validated headers/events using `@deepseek-ai/dsh-session-persistence`;
- buffered live events commit once per checkpoint (`session/flush`) or at `maxPendingEvents`;
- `open(id, 'write')` acquires an expiring lease stored in `dsh_sessions`, and lost leases fail with
  `SessionOwnershipLostError`;
- every read/write is stamped with `userScope`; an empty scope serves no sessions.

## Mount it

Profile templates in `apps/hola/desktop-runtime/profiles/{web,sdk}` disable JSONL and mount MySQL or SQLite
conditionally:

```yaml
- id: session-persistence-jsonl
  disabled: true
- insert:
    - id: session-persistence-sqlite
      name: '@colax/session-persistence-sqlite'
      disabled: !!js process.env.STORAGE_DRIVER !== 'sqlite'
      config:
        path: !!js process.env.SQLITE_PATH || '.dsh/hola.sqlite'
        userScope: !!js process.env.COLAX_USER_SCOPE ?? ''
```

## Tests

```bash
pnpm --filter @colax/session-persistence-sqlite test
```

Tests use a temporary SQLite file and always run; no external database is required.
