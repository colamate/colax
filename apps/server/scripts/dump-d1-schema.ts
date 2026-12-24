/**
 * @name dump-d1-schema.ts
 * @description 将 SQLite schema 语句导出为 D1 初始化 SQL，保证 D1 与本地 SQLite 表结构一致。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { SQLITE_SCHEMA_STATEMENTS } from '@common/database/sqlite-schema.js'

const target = resolve(import.meta.dirname, '../d1/schema.sql')
const sql = `${SQLITE_SCHEMA_STATEMENTS.map((statement) => `${statement};`).join('\n')}\n`
writeFileSync(target, sql)
process.stdout.write(`Wrote ${SQLITE_SCHEMA_STATEMENTS.length} statements to ${target}\n`)
