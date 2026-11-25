# @colax/session-persistence-mysql

MySQL-backed implementation of the Harness `SessionPersistence` service. It replaces the
shipped `dsh-session-persistence-jsonl` backend so cloud sessions survive process restarts
in the shared database instead of a per-machine JSONL directory.

## What it stores

| Table                | Content                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| `dsh_sessions`       | one row per session: validated header JSON, inherited prefix, event count, revision, write lease |
| `dsh_session_events` | append-only log: `(session_id, seq)` primary key, full event JSON                                |

The plugin creates both tables on mount (`CREATE TABLE IF NOT EXISTS`) and adds the lease
columns (`owner_id`, `owner_locked_at`) to an older table in place, so a fresh database or an
existing spike deployment both work without a separate migration step.

## Contract parity

The backend reuses the validators exported by `@deepseek-ai/dsh-session-persistence`, so it
behaves like the JSONL backend from the harness' point of view:

- event sequences are contiguous from `0`; a non-contiguous append is refused, and a read
  refuses a stored log with a hole at the requested offset;
- reads validate against the current event catalog and refuse unknown non-ignorable types;
- `append` persists, `flush` (handle or service) is the durability barrier;
- `revision` is an opaque change token (`instanceIdentity#rowRevision`).

Live sessions publish through the harness event bus, not through `handle.append`. Like the
JSONL backend, this plugin therefore registers `session/event`, `session/flush`, and
`session/disposed` listeners and routes those to the open write handle. Without them only
the creation-time seed events would reach the database.

## Batching

Buffered live events commit as **one transaction per checkpoint** (`sessions.flush` fires
before every model request, tool dispatch, and step) instead of one transaction per event.
Measured on a ten-event turn: `revision` advanced by 3–4 instead of 10. A failed commit
returns the batch to the buffer so the next checkpoint retries it rather than dropping events.
`maxPendingEvents` (default 64) caps the buffer, forcing an early commit.

## Write lease

Write ownership is claimed in the database, not only in process memory:

- `open(id, 'write')` runs an atomic `UPDATE … WHERE owner_id IS NULL OR owner_locked_at <
NOW(3) - INTERVAL leaseSeconds SECOND`; a live lease yields `SessionAlreadyOwnedError`;
- every commit (and every event-less checkpoint) refreshes `owner_locked_at`, so a long turn
  keeps its lease alive;
- a crashed process stops refreshing, and its session becomes writable again after
  `leaseSeconds` (default 60);
- a writer whose lease was taken over fails its next commit with
  `SessionOwnershipLostError` instead of interleaving with the new owner;
- a clean shutdown drains buffered events and clears the lease, so a restart is immediate.

## Mount it

```yaml
# .dsh/profiles/<profile>/cordis.patch.yml
- id: session-persistence-jsonl
  disabled: true

- insert:
    - id: session-persistence-mysql
      name: '@colax/session-persistence-mysql'
      config:
        url: !!js process.env.DATABASE_URL ?? 'mysql://colax:colax@127.0.0.1:3306/colax'
        poolSize: 10
        leaseSeconds: 60
        maxPendingEvents: 64
```

Both backends provide the same `sessionPersistence` service, so the JSONL plugin must be
disabled in the same profile.

## Known limitations

- Draining on checkpoints means a hard kill can lose the events logged since the last
  checkpoint (a model response in flight). JSONL has the same window.
- Lease acquisition fails immediately rather than waiting: after a crash, a restart within
  `leaseSeconds` sees `SessionAlreadyOwnedError` until the lease expires.
- Reads are not cached; `list()` validates every stored header on each call.

## Tests

The suite talks to a real MySQL server; without `TEST_DATABASE_URL` it skips, so the
workspace-wide `pnpm test` stays green in environments without a database.

```bash
TEST_DATABASE_URL='mysql://colax:colax@127.0.0.1:3306/colax' \
  pnpm --filter @colax/session-persistence-mysql test
```
