/**
 * @name sqlite-legacy-migration.test.ts
 * @description 本地 SQLite 旧表名迁移测试：旧表数据保留并迁移到 scope 新表名与索引/触发器。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { DatabaseSync } from 'node:sqlite'

import { describe, expect, it } from 'vitest'

import { migrateLegacySqliteNames } from '@common/database/sqlite-legacy-migration.js'
import { SQLITE_SCHEMA_STATEMENTS } from '@common/database/sqlite-schema.js'

describe('sqlite legacy naming migration', () => {
  it('renames old tables, keeps rows and replaces legacy indexes/triggers', () => {
    const database = new DatabaseSync(':memory:')
    database.exec(`
      CREATE TABLE users (
        id text PRIMARY KEY NOT NULL,
        email text NOT NULL,
        password_hash text NOT NULL,
        display_name text NOT NULL,
        avatar_url text,
        status text DEFAULT 'active' NOT NULL,
        operator_id text,
        email_verified_at integer,
        last_login_at integer,
        created_at integer DEFAULT (unixepoch() * 1000) NOT NULL,
        updated_at integer DEFAULT (unixepoch() * 1000) NOT NULL
      );
      CREATE UNIQUE INDEX users_email_uq ON users (email);
      CREATE TRIGGER trg_users_updated_at AFTER UPDATE ON users FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at BEGIN UPDATE users SET updated_at = (unixepoch() * 1000) WHERE id = NEW.id; END;
      INSERT INTO users (id, email, password_hash, display_name) VALUES ('u1', 'a@b.c', 'x', 'Legacy');
    `)

    migrateLegacySqliteNames(database)
    for (const statement of SQLITE_SCHEMA_STATEMENTS) database.exec(statement)

    const tables = database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as Array<{ name: string }>
    const names = tables.map((row) => row.name)
    expect(names).toContain('core_users')
    expect(names).not.toContain('users')
    const row = database.prepare('SELECT email FROM core_users WHERE id = ?').get('u1')
    expect(row).toEqual({ email: 'a@b.c' })

    const indexes = database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'core_users'")
      .all() as Array<{ name: string }>
    const indexNames = indexes.map((item) => item.name)
    expect(indexNames).toContain('core_users_email_uq')
    expect(indexNames).not.toContain('users_email_uq')

    const triggers = database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'trigger'")
      .all() as Array<{ name: string }>
    const triggerNames = triggers.map((item) => item.name)
    expect(triggerNames).toContain('trg_core_users_updated_at')
    expect(triggerNames).not.toContain('trg_users_updated_at')
    database.close()
  })
})
