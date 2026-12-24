/**
 * @name store.ts
 * @description SQLite 会话日志存储：建表、租约、批量提交与只读查询。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

/** dsh_sessions 行结构。 */
export interface SessionRow {
  id: string
  header: string
  inherited_event_count: number
  event_count: number
  revision: number
  owner_id: string | null
  owner_locked_at: number | null
  user_id: string
  created_at: number
  updated_at: number
}

/** 追加事件时的输入。 */
export interface AppendEventInput {
  seq: number
  event: string
}

const SESSIONS_TABLE = 'dsh_sessions'
const EVENTS_TABLE = 'dsh_session_events'

/** SQLite 会话日志存储；所有方法同步执行，由单连接保证原子性。 */
export class SqliteSessionStore {
  private readonly database: DatabaseSync

  constructor(path: string) {
    if (path !== ':memory:') {
      mkdirSync(dirname(path), { recursive: true })
    }
    this.database = new DatabaseSync(path)
    this.database.exec('PRAGMA journal_mode = WAL')
    this.database.exec('PRAGMA foreign_keys = ON')
    this.database.exec('PRAGMA busy_timeout = 5000')
    this.ensureSchema()
  }

  private ensureSchema(): void {
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS ${SESSIONS_TABLE} (
        id TEXT NOT NULL PRIMARY KEY,
        header TEXT NOT NULL,
        inherited_event_count INTEGER NOT NULL DEFAULT 0,
        event_count INTEGER NOT NULL DEFAULT 0,
        revision INTEGER NOT NULL DEFAULT 1,
        owner_id TEXT,
        owner_locked_at INTEGER,
        user_id TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
      );
      CREATE INDEX IF NOT EXISTS ${SESSIONS_TABLE}_owner ON ${SESSIONS_TABLE} (owner_id);
      CREATE INDEX IF NOT EXISTS ${SESSIONS_TABLE}_user_updated ON ${SESSIONS_TABLE} (user_id, updated_at);
      CREATE TABLE IF NOT EXISTS ${EVENTS_TABLE} (
        session_id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        event TEXT NOT NULL,
        created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
        PRIMARY KEY (session_id, seq),
        FOREIGN KEY (session_id) REFERENCES ${SESSIONS_TABLE} (id) ON DELETE CASCADE
      );
    `)
  }

  /** 在同步事务中执行写操作；失败时回滚并原样抛出错误。 */
  transaction<T>(task: () => T): T {
    this.database.exec('BEGIN IMMEDIATE')
    try {
      const result = task()
      this.database.exec('COMMIT')
      return result
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
  }

  loadRow(id: string, userScope: string): SessionRow | undefined {
    const row = this.database
      .prepare(`SELECT * FROM ${SESSIONS_TABLE} WHERE id = ? AND user_id = ? LIMIT 1`)
      .get(id, userScope)
    return row as unknown as SessionRow | undefined
  }

  listRows(userScope: string): SessionRow[] {
    return this.database
      .prepare(`SELECT * FROM ${SESSIONS_TABLE} WHERE user_id = ? ORDER BY updated_at DESC`)
      .all(userScope) as unknown as SessionRow[]
  }

  nextSeq(id: string): number {
    const row = this.database
      .prepare(`SELECT COALESCE(MAX(seq) + 1, 0) AS next FROM ${EVENTS_TABLE} WHERE session_id = ?`)
      .get(id) as { next?: number | bigint } | undefined
    return Number(row?.next ?? 0)
  }

  createRow(input: {
    id: string
    header: string
    inheritedEventCount: number
    ownerId: string
    userScope: string
    now: number
  }): void {
    this.database
      .prepare(
        `INSERT INTO ${SESSIONS_TABLE}
           (id, header, inherited_event_count, event_count, revision, owner_id, owner_locked_at, user_id, created_at, updated_at)
         VALUES (?, ?, ?, 0, 1, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.header,
        input.inheritedEventCount,
        input.ownerId,
        input.now,
        input.userScope,
        input.now,
        input.now,
      )
  }

  /** 尝试抢占可过期的写租约；返回是否成功。 */
  acquireLease(input: {
    id: string
    ownerId: string
    userScope: string
    leaseSeconds: number
    now: number
  }): boolean {
    const cutoff = input.now - input.leaseSeconds * 1000
    const result = this.database
      .prepare(
        `UPDATE ${SESSIONS_TABLE}
           SET owner_id = ?, owner_locked_at = ?, updated_at = ?
         WHERE id = ?
           AND user_id = ?
           AND (owner_id IS NULL OR owner_locked_at IS NULL OR owner_locked_at < ?)`,
      )
      .run(input.ownerId, input.now, input.now, input.id, input.userScope, cutoff)
    return Number(result.changes) !== 0
  }

  releaseLease(input: { id: string; ownerId: string; userScope: string }): void {
    this.database
      .prepare(
        `UPDATE ${SESSIONS_TABLE}
           SET owner_id = NULL, owner_locked_at = NULL
         WHERE id = ? AND owner_id = ? AND user_id = ?`,
      )
      .run(input.id, input.ownerId, input.userScope)
  }

  /** 原子写入一批事件并推进 revision；租约丢失返回 false。 */
  commitEvents(input: {
    id: string
    ownerId: string
    userScope: string
    events: readonly AppendEventInput[]
    now: number
  }): boolean {
    return this.transaction(() => {
      const insert = this.database.prepare(
        `INSERT INTO ${EVENTS_TABLE} (session_id, seq, event, created_at) VALUES (?, ?, ?, ?)`,
      )
      for (const event of input.events) {
        insert.run(input.id, event.seq, event.event, input.now)
      }
      const updated = this.database
        .prepare(
          `UPDATE ${SESSIONS_TABLE}
             SET revision = revision + 1,
                 event_count = event_count + ?,
                 owner_locked_at = ?,
                 updated_at = ?
           WHERE id = ? AND owner_id = ? AND user_id = ?`,
        )
        .run(input.events.length, input.now, input.now, input.id, input.ownerId, input.userScope)
      if (Number(updated.changes) === 0) {
        throw new LeaseLostSignal()
      }
      return true
    })
  }

  /** 仅续租不写事件；返回租约是否仍在自己手中。 */
  renewLease(input: { id: string; ownerId: string; userScope: string; now: number }): boolean {
    const result = this.database
      .prepare(
        `UPDATE ${SESSIONS_TABLE}
           SET owner_locked_at = ?, updated_at = ?
         WHERE id = ? AND owner_id = ? AND user_id = ?`,
      )
      .run(input.now, input.now, input.id, input.ownerId, input.userScope)
    return Number(result.changes) !== 0
  }

  readEvents(id: string, from: number, length: number): Array<{ event: string }> {
    return this.database
      .prepare(
        `SELECT event FROM ${EVENTS_TABLE} WHERE session_id = ? AND seq >= ? ORDER BY seq LIMIT ?`,
      )
      .all(id, from, length) as unknown as Array<{ event: string }>
  }

  close(): void {
    this.database.close()
  }
}

/** 事务内租约失效的信号，由调用方转换为契约错误。 */
export class LeaseLostSignal extends Error {
  constructor() {
    super('session lease lost')
    this.name = 'LeaseLostSignal'
  }
}
