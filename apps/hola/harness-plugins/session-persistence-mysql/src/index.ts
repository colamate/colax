/**
 * @name index.ts
 * @description MySQL-backed durable session persistence for the DeepSeek Harness host.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * MySQL-backed durable session persistence for the DeepSeek Harness host.
 *
 * The harness owns the event-sourced session log; this backend stores one
 * header row per session plus an append-only event table. It mirrors the
 * shipped JSONL backend's observable contract: contiguous seqs from zero,
 * validated fail-closed reads, single-writer ownership, and revision tokens
 * that only promise change detection.
 *
 * Three pieces of backend behavior are load-bearing:
 *
 * 1. **Live routing.** Sessions publish `session/event` records and checkpoint
 *    through `sessions.flush`; like the JSONL backend this plugin registers
 *    those listeners itself and routes them to the open write handle. Nothing
 *    reaches storage otherwise.
 * 2. **Batching.** Live events buffer on the handle and commit as one
 *    transaction per checkpoint (or when the buffer hits `maxPendingEvents`),
 *    so a twenty-event turn costs one round trip per checkpoint instead of
 *    twenty writes. `flush` is still the durability barrier.
 * 3. **Lease.** Write ownership is claimed in the database, not only in
 *    process memory: a stale owner (crashed process) is taken over after
 *    `leaseSeconds`, and a writer that lost its lease fails with
 *    `SessionOwnershipLostError` instead of silently interleaving.
 *
 * Deployment tables are created on mount (`ensureSchema`) so a fresh database
 * works without a separate migration step for the harness-owned tables.
 */
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import {
  SessionPersistence,
  SessionAlreadyExistsError,
  SessionAlreadyOwnedError,
  SessionHandleClosedError,
  SessionOwnershipLostError,
  SessionPersistenceNotFoundError,
  SessionPersistenceRevision,
  SessionReadOnlyError,
  assertContiguous,
  assertStoredId,
  materializeAppendBatch,
  materializeCreateHeader,
  validateStoredEvents,
  type SessionAccess,
  type SessionHandle,
  type SessionHandleAppendOptions,
  type SessionHandleFlushOptions,
  type SessionHandleReadOptions,
  type SessionHandleReadResult,
  type SessionPersistenceCreateOptions,
  type SessionPersistenceListOptions,
  type SessionPersistenceOpenOptions,
  type SessionPersistenceSnapshot,
  type SessionPersistenceStatOptions,
} from '@deepseek-ai/dsh-session-persistence'
import type {
  SessionEvent,
  SessionHeader,
  SessionId,
  SessionLogOffset,
} from '@deepseek-ai/dsh-session'
import { randomUUID } from 'node:crypto'
import { createPool, type Pool } from 'mysql2/promise'

/** Plugin config. */
export interface Config {
  /** MySQL connection URL, for example `mysql://colax:colax@127.0.0.1:3306/colax`. */
  url: string
  /** Maximum pool connections. */
  poolSize?: number
  /** How long a write lease survives without a heartbeat, in seconds. */
  leaseSeconds?: number
  /** Commit buffered live events once this many are queued. */
  maxPendingEvents?: number
  /**
   * Product user id this Host process serves. Every row this backend reads or
   * writes is stamped with it, so two Hosts sharing one database never see
   * each other's sessions. An empty scope serves no sessions at all.
   */
  userScope?: string
}

/** Loader schema for the MySQL backend config. */
export const Config: z<Config> = z.object({
  url: z.string().required(),
  poolSize: z.natural().min(1).default(10),
  leaseSeconds: z.natural().min(1).default(60),
  maxPendingEvents: z.natural().min(1).default(64),
  userScope: z.string().default(''),
})

/** Plugin label for diagnostics. */
export const name = 'session-persistence-mysql'

const SESSIONS_TABLE = 'dsh_sessions'
const EVENTS_TABLE = 'dsh_session_events'

interface SessionsTableColumns {
  owner_id?: string
  owner_locked_at?: string
  user_id?: string
}

/** Read the optional columns so an existing deployment can be upgraded in place. */
async function existingColumns(pool: Pool): Promise<SessionsTableColumns> {
  const [rows] = await pool.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [SESSIONS_TABLE],
  )
  const names = (rows as Array<{ COLUMN_NAME: string }>).map((row) => row.COLUMN_NAME)
  return {
    owner_id: names.includes('owner_id') ? 'owner_id' : undefined,
    owner_locked_at: names.includes('owner_locked_at') ? 'owner_locked_at' : undefined,
    user_id: names.includes('user_id') ? 'user_id' : undefined,
  }
}

/** Create the backend-owned tables when they are missing, then add newer columns. */
export async function ensureSchema(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ${SESSIONS_TABLE} (
      id VARCHAR(191) NOT NULL PRIMARY KEY,
      header JSON NOT NULL,
      inherited_event_count INT UNSIGNED NOT NULL DEFAULT 0,
      event_count INT UNSIGNED NOT NULL DEFAULT 0,
      revision BIGINT UNSIGNED NOT NULL DEFAULT 1,
      owner_id VARCHAR(191) NULL,
      owner_locked_at DATETIME(3) NULL,
      user_id VARCHAR(191) NOT NULL DEFAULT '',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX ${SESSIONS_TABLE}_owner (owner_id),
      INDEX ${SESSIONS_TABLE}_user_updated (user_id, updated_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ${EVENTS_TABLE} (
      session_id VARCHAR(191) NOT NULL,
      seq INT UNSIGNED NOT NULL,
      event JSON NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (session_id, seq),
      CONSTRAINT ${EVENTS_TABLE}_session_fk
        FOREIGN KEY (session_id) REFERENCES ${SESSIONS_TABLE} (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `)

  const columns = await existingColumns(pool)
  if (columns.owner_id === undefined) {
    await pool.query(`ALTER TABLE ${SESSIONS_TABLE} ADD COLUMN owner_id VARCHAR(191) NULL`)
  }
  if (columns.owner_locked_at === undefined) {
    await pool.query(`ALTER TABLE ${SESSIONS_TABLE} ADD COLUMN owner_locked_at DATETIME(3) NULL`)
  }
  if (columns.user_id === undefined) {
    await pool.query(
      `ALTER TABLE ${SESSIONS_TABLE} ADD COLUMN user_id VARCHAR(191) NOT NULL DEFAULT ''`,
    )
    await pool.query(
      `ALTER TABLE ${SESSIONS_TABLE} ADD INDEX ${SESSIONS_TABLE}_user_updated (user_id, updated_at)`,
    )
  }
}

interface SessionRow {
  id: string
  header: unknown
  inherited_event_count: number
  event_count: number
  revision: string | number
  owner_id: string | null
}

interface EventRow {
  event: unknown
}

function parseJson<T>(value: unknown): T {
  return (typeof value === 'string' ? JSON.parse(value) : value) as T
}

/** Decode a stored header and validate it against its row identity. */
function readHeader(row: SessionRow): SessionHeader {
  const header = materializeCreateHeader(parseJson<SessionHeader>(row.header))
  assertStoredId(row.id as SessionId, header)
  return header
}

/** One open channel onto a MySQL-backed session log. */
export class MysqlSessionHandle implements SessionHandle {
  private closed = false
  /** Next stored seq this handle may append. */
  private cursor: number
  /** Live events waiting for the next checkpoint commit. */
  private pending: SessionEvent[] = []
  /** Serializes every write through this handle so ordering survives async I/O. */
  private chain: Promise<void> = Promise.resolve()

  constructor(
    private readonly backend: MysqlSessionPersistence,
    private readonly pool: Pool,
    /** This process's lease identity, also stamped on rows it owns. */
    private readonly ownerId: string,
    private readonly leaseSeconds: number,
    private readonly maxPendingEvents: number,
    readonly id: SessionId,
    readonly header: SessionHeader,
    readonly inheritedEventCount: SessionLogOffset,
    readonly access: SessionAccess,
    nextSeq: number,
    /** Whether this handle owns the database lease for the id. */
    readonly ownsWriteClaim: boolean,
  ) {
    this.cursor = nextSeq
  }

  private assertOpen(operation: string): void {
    if (this.closed) {
      throw new SessionHandleClosedError(this.id, operation)
    }
  }

  private assertWritable(operation: string): void {
    if (this.access !== 'write') {
      throw new SessionReadOnlyError(this.id, operation)
    }
  }

  /** Queue one write behind every earlier write of this handle. */
  private enqueue(operation: () => Promise<void>): Promise<void> {
    const run = this.chain.then(operation, operation)
    this.chain = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  /** Reserve the next seqs before the commit runs, keeping the cursor monotonic. */
  private reserve(events: readonly SessionEvent[]): void {
    assertContiguous(this.id, events, this.cursor)
    this.cursor += events.length
  }

  /** One transaction for every buffered event, plus a lease heartbeat. */
  private async commit(events: readonly SessionEvent[]): Promise<void> {
    const connection = await this.pool.getConnection()
    try {
      await connection.beginTransaction()
      const values = events.map((event) => [this.id, event.seq, JSON.stringify(event)])
      await connection.query(`INSERT INTO ${EVENTS_TABLE} (session_id, seq, event) VALUES ?`, [
        values,
      ])
      const [result] = await connection.execute(
        `UPDATE ${SESSIONS_TABLE}
         SET revision = revision + 1,
             event_count = event_count + ?,
             owner_locked_at = NOW(3)
         WHERE id = ? AND owner_id = ? AND user_id = ?`,
        [events.length, this.id, this.ownerId, this.backend.userScope],
      )
      if ((result as { affectedRows?: number }).affectedRows === 0) {
        throw new SessionOwnershipLostError(this.id)
      }
      await connection.commit()
    } catch (error) {
      await connection.rollback().catch(() => undefined)
      throw error
    } finally {
      connection.release()
    }
  }

  /** Renew the lease at a checkpoint that has no new events to store. */
  private async renew(): Promise<void> {
    const [result] = await this.pool.execute(
      `UPDATE ${SESSIONS_TABLE} SET owner_locked_at = NOW(3)
        WHERE id = ? AND owner_id = ? AND user_id = ?`,
      [this.id, this.ownerId, this.backend.userScope],
    )
    if ((result as { affectedRows?: number }).affectedRows === 0) {
      throw new SessionOwnershipLostError(this.id)
    }
  }

  /**
   * Drain the buffer as one transaction. On failure the batch returns to the
   * buffer so the next checkpoint retries it instead of dropping events.
   */
  private enqueueCommit(extra?: readonly SessionEvent[]): Promise<void> {
    return this.enqueue(async () => {
      const buffered = this.pending
      this.pending = []
      const batch =
        extra === undefined || extra.length === 0
          ? buffered
          : [...buffered, ...(extra as readonly SessionEvent[])]
      if (batch.length === 0) {
        await this.renew()
        return
      }
      try {
        await this.commit(batch)
      } catch (error) {
        this.pending = [...batch, ...this.pending]
        throw error
      }
    })
  }

  async read(
    offset = 0,
    length?: number,
    _options?: SessionHandleReadOptions,
  ): Promise<SessionHandleReadResult> {
    this.assertOpen('read')

    const from = Math.max(0, Math.trunc(offset))
    const [rows] = await this.pool.execute(
      `SELECT event FROM ${EVENTS_TABLE} WHERE session_id = ? AND seq >= ? ORDER BY seq LIMIT ?`,
      [this.id, from, length === undefined ? 1_000_000 : Math.max(0, Math.trunc(length))],
    )

    const events = (rows as EventRow[]).map((row) => parseJson<SessionEvent>(row.event))
    // Fail closed on a hole: a stored log must stay contiguous from the
    // requested offset, exactly like the shipped backend's read validation.
    assertContiguous(this.id, events, from)
    const validated = validateStoredEvents(this.header, events)

    return { eventState: 'detached', events: validated }
  }

  async append(
    events: readonly SessionEvent[],
    _options?: SessionHandleAppendOptions,
  ): Promise<void> {
    this.assertOpen('append')
    this.assertWritable('append')

    if (events.length === 0) {
      return
    }

    const batch = materializeAppendBatch(events)
    this.reserve(batch)
    await this.enqueueCommit(batch)
  }

  /**
   * Buffer one live event published by the session feed. It becomes durable at
   * the next checkpoint (`session/flush`) or once the buffer reaches
   * `maxPendingEvents`; failures leave the batch buffered for a retry.
   */
  enqueueLive(event: SessionEvent, onError: (error: unknown) => void): void {
    if (this.closed) {
      return
    }
    if (this.access !== 'write') {
      onError(new SessionReadOnlyError(this.id, 'session/event'))
      return
    }

    try {
      const batch = materializeAppendBatch([event])
      this.reserve(batch)
      this.pending.push(...batch)
    } catch (error) {
      onError(error)
      return
    }

    if (this.pending.length >= this.maxPendingEvents) {
      void this.enqueueCommit().catch(onError)
    }
  }

  /** Commit buffered events; the checkpoint barrier for live sessions. */
  async drain(): Promise<void> {
    await this.enqueueCommit()
  }

  async flush(_options?: SessionHandleFlushOptions): Promise<void> {
    this.assertOpen('flush')
    this.assertWritable('flush')
    await this.enqueueCommit()
  }

  async close(): Promise<void> {
    if (this.closed) {
      return
    }
    this.closed = true
    try {
      await this.enqueueCommit()
    } catch {
      // Closing must not turn a failed checkpoint into a failed shutdown; the
      // buffered events stay unrecoverable only if the process never retried.
    }
    await this.backend.release(this)
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.close()
  }
}

/** MySQL session-persistence service. */
export class MysqlSessionPersistence extends SessionPersistence {
  override readonly name = 'session-persistence-mysql'

  /** Process-local instance identity, part of revision tokens and write leases. */
  readonly instanceId = randomUUID()
  private readonly writeHandles = new Map<string, MysqlSessionHandle>()

  constructor(
    ctx: Context,
    private readonly pool: Pool,
    private readonly leaseSeconds = 60,
    private readonly maxPendingEvents = 64,
    /** Product user id this process serves; empty means "serve no sessions". */
    readonly userScope = '',
  ) {
    super(ctx)
    // Cordis traces service method calls through a proxy that rebinds `this`;
    // binding here keeps private state (`pool`, ownership maps) reachable from
    // the proxied entry points.
    this.create = this.create.bind(this)
    this.open = this.open.bind(this)
    this.stat = this.stat.bind(this)
    this.list = this.list.bind(this)
    this.flush = this.flush.bind(this)
  }

  /** Whether this process serves a concrete product user. */
  private get scoped(): boolean {
    return this.userScope !== ''
  }

  private async loadRow(id: SessionId): Promise<SessionRow | undefined> {
    const [rows] = await this.pool.execute(
      `SELECT * FROM ${SESSIONS_TABLE} WHERE id = ? AND user_id = ? LIMIT 1`,
      [id, this.userScope],
    )
    const list = rows as SessionRow[]
    return list[0]
  }

  private async nextSeq(id: SessionId): Promise<number> {
    const [rows] = await this.pool.execute(
      `SELECT COALESCE(MAX(seq) + 1, 0) AS next FROM ${EVENTS_TABLE} WHERE session_id = ?`,
      [id],
    )
    const list = rows as Array<{ next: number | string }>
    return Number(list[0]?.next ?? 0)
  }

  private claim(id: SessionId): void {
    if (this.writeHandles.has(id)) {
      throw new SessionAlreadyOwnedError(id)
    }
  }

  /**
   * Take the database lease, or fail with the reason. A lease left by a
   * crashed process expires after `leaseSeconds`; until then it is honored.
   */
  private async acquireLease(id: SessionId): Promise<void> {
    const [result] = await this.pool.execute(
      `UPDATE ${SESSIONS_TABLE}
         SET owner_id = ?, owner_locked_at = NOW(3)
       WHERE id = ?
         AND user_id = ?
         AND (owner_id IS NULL OR owner_locked_at < NOW(3) - INTERVAL ? SECOND)`,
      [this.instanceId, id, this.userScope, this.leaseSeconds],
    )
    if ((result as { affectedRows?: number }).affectedRows !== 0) {
      return
    }

    const row = await this.loadRow(id)
    if (!row) {
      throw new SessionPersistenceNotFoundError(id)
    }
    throw new SessionAlreadyOwnedError(id)
  }

  private async releaseLease(id: SessionId): Promise<void> {
    await this.pool
      .execute(
        `UPDATE ${SESSIONS_TABLE}
           SET owner_id = NULL, owner_locked_at = NULL
         WHERE id = ? AND owner_id = ? AND user_id = ?`,
        [id, this.instanceId, this.userScope],
      )
      .catch(() => undefined)
  }

  private revisionOf(row: SessionRow): SessionPersistenceRevision {
    return SessionPersistenceRevision(`${this.instanceId}#${String(row.revision)}`)
  }

  private snapshotOf(row: SessionRow): SessionPersistenceSnapshot {
    return {
      header: readHeader(row),
      revision: this.revisionOf(row),
      eventCount: Number(row.event_count),
    }
  }

  private register(handle: MysqlSessionHandle): void {
    if (handle.access === 'write') {
      this.writeHandles.set(handle.id, handle)
    }
  }

  async create(
    header: SessionHeader,
    options?: SessionPersistenceCreateOptions,
  ): Promise<SessionHandle> {
    options?.signal?.throwIfAborted()

    const meta = materializeCreateHeader(header)
    const inherited = Number(options?.inheritedEventCount ?? 0)

    if (meta.isSeeded && inherited <= 0) {
      throw new TypeError('create: a seeded session requires a positive inheritedEventCount')
    }
    if (!meta.isSeeded && inherited !== 0) {
      throw new TypeError('create: inheritedEventCount must be 0 when the session is not seeded')
    }

    this.claim(meta.id)

    if (!this.scoped) {
      throw new Error(
        'session-persistence-mysql: no user scope configured; refusing to create an unowned session',
      )
    }

    try {
      await this.pool.execute(
        `INSERT INTO ${SESSIONS_TABLE}
           (id, header, inherited_event_count, event_count, revision, owner_id, owner_locked_at, user_id)
         VALUES (?, ?, ?, 0, 1, ?, NOW(3), ?)`,
        [meta.id, JSON.stringify(meta), inherited, this.instanceId, this.userScope],
      )
    } catch (error) {
      if (isDuplicateEntry(error)) {
        throw new SessionAlreadyExistsError(meta.id)
      }
      throw error
    }

    const handle = new MysqlSessionHandle(
      this,
      this.pool,
      this.instanceId,
      this.leaseSeconds,
      this.maxPendingEvents,
      meta.id,
      meta,
      inherited as SessionLogOffset,
      'write',
      0,
      true,
    )
    this.register(handle)
    return handle
  }

  async open(
    id: SessionId,
    access: SessionAccess,
    options?: SessionPersistenceOpenOptions,
  ): Promise<SessionHandle> {
    options?.signal?.throwIfAborted()

    if (access === 'write') {
      this.claim(id)
      await this.acquireLease(id)
    }

    const row = await this.loadRow(id)
    if (!row) {
      throw new SessionPersistenceNotFoundError(id)
    }

    const header = readHeader(row)
    const cursor = await this.nextSeq(id)

    const handle = new MysqlSessionHandle(
      this,
      this.pool,
      this.instanceId,
      this.leaseSeconds,
      this.maxPendingEvents,
      id,
      header,
      Number(row.inherited_event_count) as SessionLogOffset,
      access,
      cursor,
      access === 'write',
    )

    this.register(handle)
    return handle
  }

  async stat(
    id: SessionId,
    options?: SessionPersistenceStatOptions,
  ): Promise<SessionPersistenceSnapshot | undefined> {
    options?.signal?.throwIfAborted()
    const row = await this.loadRow(id)
    return row ? this.snapshotOf(row) : undefined
  }

  async list(
    options?: SessionPersistenceListOptions,
  ): Promise<readonly SessionPersistenceSnapshot[]> {
    options?.signal?.throwIfAborted()
    if (!this.scoped) {
      return []
    }
    const [rows] = await this.pool.execute(
      `SELECT * FROM ${SESSIONS_TABLE} WHERE user_id = ? ORDER BY updated_at DESC`,
      [this.userScope],
    )
    return (rows as SessionRow[]).map((row) => this.snapshotOf(row))
  }

  /** Durability barrier across every live write handle. */
  async flush(): Promise<void> {
    const failures: unknown[] = []
    for (const handle of this.writeHandles.values()) {
      try {
        await handle.flush()
      } catch (error) {
        failures.push(error)
      }
    }
    if (failures.length > 0) {
      throw new AggregateError(failures, 'flush failed for one or more sessions')
    }
  }

  /** Route one live session event to its open write handle. */
  enqueueLive(id: SessionId, event: SessionEvent, onError: (error: unknown) => void): void {
    this.writeHandles.get(id)?.enqueueLive(event, onError)
  }

  /** Drain the queued writes of one live session, if it has an open handle. */
  async drainSession(id: SessionId): Promise<void> {
    const handle = this.writeHandles.get(id)
    if (handle === undefined) {
      return
    }
    await handle.drain()
    await handle.flush()
  }

  /** Close the handle of a session the store disposed, releasing its claim. */
  async disposeSession(id: SessionId): Promise<void> {
    const handle = this.writeHandles.get(id)
    if (handle === undefined) {
      return
    }
    await handle.close().catch(() => undefined)
  }

  /** Close every open handle, the backend's complete teardown. */
  async disposeAll(): Promise<void> {
    const failures: unknown[] = []
    // `close` releases the lease, which removes the entry; deleting here first
    // would skip that release.
    for (const handle of this.writeHandles.values()) {
      try {
        await handle.close()
      } catch (error) {
        failures.push(error)
      }
    }
    if (failures.length > 0) {
      throw new AggregateError(failures, `${this.name} dispose failed`)
    }
  }

  /** Release the write lease for a closing handle. */
  async release(handle: MysqlSessionHandle): Promise<void> {
    if (handle.ownsWriteClaim && this.writeHandles.get(handle.id) === handle) {
      this.writeHandles.delete(handle.id)
      // Await so a clean shutdown clears the lease before the pool closes; a
      // crash leaves only an expiring lease behind.
      await this.releaseLease(handle.id)
    }
  }
}

function isDuplicateEntry(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'ER_DUP_ENTRY'
  )
}

/** Install the backend on a Cordis context. */
export async function apply(ctx: Context, config: Config): Promise<void> {
  const pool = createPool({
    uri: config.url,
    connectionLimit: config.poolSize ?? 10,
  })

  await ensureSchema(pool)

  let instance: MysqlSessionPersistence | undefined
  let service: unknown
  ctx.effect(function* () {
    service = ctx.plugin({
      name: 'session-persistence-mysql-service',
      apply(serviceCtx: Context) {
        instance = new MysqlSessionPersistence(
          serviceCtx,
          pool,
          config.leaseSeconds ?? 60,
          config.maxPendingEvents ?? 64,
          config.userScope ?? '',
        )
      },
    })
    yield (service as { dispose: () => void }).dispose
  }, 'session-persistence-mysql service')

  if (service !== undefined) {
    await (service as { await: () => Promise<void> }).await()
  }

  if (instance === undefined) {
    throw new Error('session-persistence-mysql: service construction did not run')
  }
  const persistence = instance

  ctx.effect(function* () {
    yield async () => {
      await persistence.disposeAll()
      await pool.end()
    }
    yield ctx.on('session/event', (session: { id: SessionId }, event: SessionEvent) => {
      persistence.enqueueLive(session.id, event, (error) => {
        ctx.logger.warn(
          `session-persistence-mysql: background write for session "${session.id}" failed: ${String(error)}`,
        )
      })
    })
    yield ctx.on('session/flush', (session: { id: SessionId }) =>
      persistence.drainSession(session.id),
    )
    yield ctx.on('session/disposed', (session: { id: SessionId }) =>
      persistence.disposeSession(session.id),
    )
  }, 'session-persistence-mysql live routing')
}
