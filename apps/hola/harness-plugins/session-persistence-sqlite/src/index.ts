/**
 * @name index.ts
 * @description SQLite-backed durable session persistence for the DeepSeek Harness host.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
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

import { LeaseLostSignal, SqliteSessionStore, type SessionRow } from './store.js'

/** Plugin config. */
export interface Config {
  /** SQLite 数据库文件路径，例如 `<appData>/hola.sqlite`；`:memory:` 用于测试。 */
  path: string
  /** 租约时长（秒）。 */
  leaseSeconds?: number
  /** 缓冲事件达到该数量时提前提交。 */
  maxPendingEvents?: number
  /** 当前 Host 服务的产品用户 id；空值不服务任何会话。 */
  userScope?: string
}

/** Loader schema for the SQLite backend config. */
export const Config: z<Config> = z.object({
  path: z.string().required(),
  leaseSeconds: z.natural().min(1).default(60),
  maxPendingEvents: z.natural().min(1).default(64),
  userScope: z.string().default(''),
})

/** Plugin label for diagnostics. */
export const name = 'session-persistence-sqlite'

function parseJson<T>(value: unknown): T {
  return (typeof value === 'string' ? JSON.parse(value) : value) as T
}

function readHeader(row: SessionRow): SessionHeader {
  const header = materializeCreateHeader(parseJson<SessionHeader>(row.header))
  assertStoredId(row.id as SessionId, header)
  return header
}

function isDuplicateEntry(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof (error as { message?: unknown }).message === 'string' &&
    (error as { message: string }).message.includes('UNIQUE constraint failed')
  )
}

/** One open channel onto a SQLite-backed session log. */
export class SqliteSessionHandle implements SessionHandle {
  private closed = false
  private cursor: number
  private pending: SessionEvent[] = []
  private chain: Promise<void> = Promise.resolve()

  constructor(
    private readonly backend: SqliteSessionPersistence,
    private readonly store: SqliteSessionStore,
    private readonly ownerId: string,
    private readonly maxPendingEvents: number,
    readonly id: SessionId,
    readonly header: SessionHeader,
    readonly inheritedEventCount: SessionLogOffset,
    readonly access: SessionAccess,
    nextSeq: number,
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

  private enqueue(operation: () => Promise<void>): Promise<void> {
    const run = this.chain.then(operation, operation)
    this.chain = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  private reserve(events: readonly SessionEvent[]): void {
    assertContiguous(this.id, events, this.cursor)
    this.cursor += events.length
  }

  private async commit(events: readonly SessionEvent[]): Promise<void> {
    const now = Date.now()
    try {
      this.store.commitEvents({
        id: this.id,
        ownerId: this.ownerId,
        userScope: this.backend.userScope,
        events: events.map((event) => ({ seq: event.seq, event: JSON.stringify(event) })),
        now,
      })
    } catch (error) {
      if (error instanceof LeaseLostSignal) {
        throw new SessionOwnershipLostError(this.id)
      }
      throw error
    }
  }

  private async renew(): Promise<void> {
    const changed = this.store.renewLease({
      id: this.id,
      ownerId: this.ownerId,
      userScope: this.backend.userScope,
      now: Date.now(),
    })
    if (!changed) {
      throw new SessionOwnershipLostError(this.id)
    }
  }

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
    const rows = this.store.readEvents(
      this.id,
      from,
      length === undefined ? 1_000_000 : Math.max(0, Math.trunc(length)),
    )
    const events = rows.map((row) => parseJson<SessionEvent>(row.event))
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
      // 关闭不应把失败的检查点升级成关闭失败；未提交事件仍保留在缓冲区中。
    }
    await this.backend.release(this)
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.close()
  }
}

/** SQLite session-persistence service. */
export class SqliteSessionPersistence extends SessionPersistence {
  override readonly name = 'session-persistence-sqlite'

  /** Process-local instance identity, part of revision tokens and write leases. */
  readonly instanceId = randomUUID()
  private readonly writeHandles = new Map<string, SqliteSessionHandle>()

  constructor(
    ctx: Context,
    private readonly store: SqliteSessionStore,
    private readonly leaseSeconds = 60,
    private readonly maxPendingEvents = 64,
    readonly userScope = '',
  ) {
    super(ctx)
    this.create = this.create.bind(this)
    this.open = this.open.bind(this)
    this.stat = this.stat.bind(this)
    this.list = this.list.bind(this)
    this.flush = this.flush.bind(this)
  }

  private get scoped(): boolean {
    return this.userScope !== ''
  }

  private async loadRow(id: SessionId): Promise<SessionRow | undefined> {
    return this.store.loadRow(id, this.userScope)
  }

  private claim(id: SessionId): void {
    if (this.writeHandles.has(id)) {
      throw new SessionAlreadyOwnedError(id)
    }
  }

  private async acquireLease(id: SessionId): Promise<void> {
    const acquired = this.store.acquireLease({
      id,
      ownerId: this.instanceId,
      userScope: this.userScope,
      leaseSeconds: this.leaseSeconds,
      now: Date.now(),
    })
    if (acquired) {
      return
    }
    const row = await this.loadRow(id)
    if (!row) {
      throw new SessionPersistenceNotFoundError(id)
    }
    throw new SessionAlreadyOwnedError(id)
  }

  private async releaseLease(id: SessionId): Promise<void> {
    try {
      this.store.releaseLease({ id, ownerId: this.instanceId, userScope: this.userScope })
    } catch {
      // 释放租约失败不影响关闭流程。
    }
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

  private register(handle: SqliteSessionHandle): void {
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
        'session-persistence-sqlite: no user scope configured; refusing to create an unowned session',
      )
    }

    try {
      this.store.createRow({
        id: meta.id,
        header: JSON.stringify(meta),
        inheritedEventCount: inherited,
        ownerId: this.instanceId,
        userScope: this.userScope,
        now: Date.now(),
      })
    } catch (error) {
      if (isDuplicateEntry(error)) {
        throw new SessionAlreadyExistsError(meta.id)
      }
      throw error
    }

    const handle = new SqliteSessionHandle(
      this,
      this.store,
      this.instanceId,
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

    const handle = new SqliteSessionHandle(
      this,
      this.store,
      this.instanceId,
      this.maxPendingEvents,
      id,
      readHeader(row),
      Number(row.inherited_event_count) as SessionLogOffset,
      access,
      this.store.nextSeq(id),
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
    return this.store.listRows(this.userScope).map((row) => this.snapshotOf(row))
  }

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

  enqueueLive(id: SessionId, event: SessionEvent, onError: (error: unknown) => void): void {
    this.writeHandles.get(id)?.enqueueLive(event, onError)
  }

  async drainSession(id: SessionId): Promise<void> {
    const handle = this.writeHandles.get(id)
    if (handle === undefined) {
      return
    }
    await handle.drain()
    await handle.flush()
  }

  async disposeSession(id: SessionId): Promise<void> {
    const handle = this.writeHandles.get(id)
    if (handle === undefined) {
      return
    }
    await handle.close().catch(() => undefined)
  }

  async disposeAll(): Promise<void> {
    const failures: unknown[] = []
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

  async release(handle: SqliteSessionHandle): Promise<void> {
    if (handle.ownsWriteClaim && this.writeHandles.get(handle.id) === handle) {
      this.writeHandles.delete(handle.id)
      await this.releaseLease(handle.id)
    }
  }
}

/** Install the SQLite backend on a Cordis context. */
export async function apply(ctx: Context, config: Config): Promise<void> {
  const store = new SqliteSessionStore(config.path)
  let instance: SqliteSessionPersistence | undefined
  let service: unknown

  ctx.effect(function* () {
    service = ctx.plugin({
      name: 'session-persistence-sqlite-service',
      apply(serviceCtx: Context) {
        instance = new SqliteSessionPersistence(
          serviceCtx,
          store,
          config.leaseSeconds ?? 60,
          config.maxPendingEvents ?? 64,
          config.userScope ?? '',
        )
      },
    })
    yield (service as { dispose: () => void }).dispose
  }, 'session-persistence-sqlite service')

  if (service !== undefined) {
    await (service as { await: () => Promise<void> }).await()
  }
  if (instance === undefined) {
    throw new Error('session-persistence-sqlite: service construction did not run')
  }
  const persistence = instance

  ctx.effect(function* () {
    yield async () => {
      await persistence.disposeAll()
      store.close()
    }
    yield ctx.on('session/event', (session: { id: SessionId }, event: SessionEvent) => {
      persistence.enqueueLive(session.id, event, (error) => {
        ctx.logger.warn(
          `session-persistence-sqlite: background write for session "${session.id}" failed: ${String(error)}`,
        )
      })
    })
    yield ctx.on('session/flush', (session: { id: SessionId }) =>
      persistence.drainSession(session.id),
    )
    yield ctx.on('session/disposed', (session: { id: SessionId }) =>
      persistence.disposeSession(session.id),
    )
  }, 'session-persistence-sqlite live routing')
}

export { SqliteSessionStore } from './store.js'
