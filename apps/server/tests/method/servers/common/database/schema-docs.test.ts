/**
 * @name schema-docs.test.ts
 * @description 数据库文档一致性测试：schema.mysql / schema.sqlite 与 docs/database 的表的条目保持同步。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../../../')
const docsRoot = resolve(repoRoot, 'docs/database')

function tableNames(file: string): string[] {
  const source = readFileSync(file, 'utf8')
  const names = new Set<string>()
  const pattern = /(?:mysqlTable|sqliteTable)\(\s*'([a-z_]+)'/g
  for (const match of source.matchAll(pattern)) {
    if (match[1] !== undefined) names.add(match[1])
  }
  return [...names].sort()
}

const EXPECTED_TABLES = [
  'admin_manager_roles',
  'admin_managers',
  'core_audit_logs',
  'core_email_verifications',
  'core_oauth_identities',
  'core_oauth_tickets',
  'core_operators',
  'core_permissions',
  'core_refresh_tokens',
  'core_role_permissions',
  'core_roles',
  'core_user_roles',
  'core_users',
  'hola_agents',
  'hola_ai_provider_models',
  'hola_ai_providers',
  'hola_automation_runs',
  'hola_automations',
  'hola_mcp_servers',
  'hola_projects',
  'hola_resources',
  'hola_session_agents',
  'hola_session_attachments',
  'hola_session_events',
  'hola_session_files',
  'hola_sessions',
  'hola_skills',
  'hola_tasks',
  'hola_templates',
  'hola_workspaces',
  'hub_asset_reviews',
  'hub_asset_versions',
  'hub_assets',
  'hub_installations',
  'hub_requirement_comments',
  'hub_requirement_votes',
  'hub_requirements',
] as const

const LEGACY_TABLES = [
  'operators',
  'users',
  'managers',
  'roles',
  'permissions',
  'role_permissions',
  'user_roles',
  'manager_roles',
  'refresh_tokens',
  'audit_logs',
  'openbot_projects',
  'openbot_tasks',
  'openbot_resources',
  'ai_providers',
  'provider_models',
  'skills',
  'mcp_servers',
  'agents',
] as const

const ALLOWED_SCOPES = ['core_', 'hola_', 'admin_', 'dsh_', 'hub_'] as const

const EXPECTED_DSH_TABLES = ['dsh_sessions', 'dsh_session_events'] as const

const DOC_FILES = [
  'README.md',
  '00-naming-standard.md',
  '01-overview.md',
  '02-er-diagrams.md',
  '03-tables.md',
  '04-dsh-tables.md',
  '05-module-mapping.md',
  '06-session-events.md',
  '07-storage-drivers.md',
  '08-migrations.md',
  '09-online-d1-state.md',
] as const

describe('database docs consistency', () => {
  it('keeps MySQL and SQLite schemas aligned on all 37 product tables', () => {
    const mysqlTables = tableNames(
      resolve(repoRoot, 'apps/server/src/servers/common/database/schema.mysql.ts'),
    )
    const sqliteTables = tableNames(
      resolve(repoRoot, 'apps/server/src/servers/common/database/schema.sqlite.ts'),
    )
    expect(mysqlTables).toEqual([...EXPECTED_TABLES].sort())
    expect(sqliteTables).toEqual(mysqlTables)
    for (const table of [...mysqlTables, ...EXPECTED_DSH_TABLES]) {
      expect(
        ALLOWED_SCOPES.some((scope) => table.startsWith(scope)),
        `表 ${table} 必须带 core_/hola_/admin_/dsh_/hub_ scope 前缀`,
      ).toBe(true)
      expect(table, `表 ${table} 必须为小写 snake_case`).toMatch(/^[a-z][a-z0-9_]*$/)
    }
  })

  it('documents every product table and DSH table and keeps all docs files present', () => {
    for (const file of DOC_FILES) {
      expect(existsSync(resolve(docsRoot, file)), `missing docs/database/${file}`).toBe(true)
    }
    const tablesDoc = readFileSync(resolve(docsRoot, '03-tables.md'), 'utf8')
    for (const table of EXPECTED_TABLES) {
      expect(tablesDoc, `03-tables.md 缺少表 ${table}`).toContain(`### \`${table}\``)
    }
    const dshDoc = readFileSync(resolve(docsRoot, '04-dsh-tables.md'), 'utf8')
    for (const table of EXPECTED_DSH_TABLES) {
      expect(dshDoc, `04-dsh-tables.md 缺少表 ${table}`).toContain(`### \`${table}\``)
    }
    const readme = readFileSync(resolve(docsRoot, 'README.md'), 'utf8')
    for (const table of [...EXPECTED_TABLES, ...EXPECTED_DSH_TABLES]) {
      expect(readme, `README.md 表清单缺少 ${table}`).toContain(`\`${table}\``)
    }
    const namingDoc = readFileSync(resolve(docsRoot, '00-naming-standard.md'), 'utf8')
    for (const table of [...EXPECTED_TABLES, ...EXPECTED_DSH_TABLES]) {
      expect(namingDoc, `00-naming-standard.md 归属矩阵缺少 ${table}`).toContain(`\`${table}\``)
    }
    for (const table of LEGACY_TABLES) {
      expect(namingDoc, `00-naming-standard.md 迁移映射缺少旧表 ${table}`).toContain(`\`${table}\``)
    }
    for (const scope of ['core_', 'hola_', 'admin_', 'dsh_', 'hub_']) {
      expect(namingDoc).toContain(scope)
    }
  })

  it('keeps D1 schema statements aligned with the SQLite schema tables', () => {
    const d1Schema = readFileSync(resolve(repoRoot, 'apps/server/d1/schema.sql'), 'utf8')
    const tables = [...d1Schema.matchAll(/CREATE TABLE IF NOT EXISTS `([a-z_]+)`/g)]
      .map((match) => match[1])
      .filter((name): name is string => name !== undefined)
      .sort()
    expect(tables).toEqual([...EXPECTED_TABLES].sort())
  })

  it('D1 增量迁移不含空语句，避免 wrangler d1 execute 报 SQL code did not contain a statement', () => {
    const dir = resolve(repoRoot, 'apps/server/d1/migrations')
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.sql'))) {
      const sql = readFileSync(resolve(dir, file), 'utf8')
      expect(sql, `${file} 含 ;; 空语句`).not.toContain(';;')
    }
  })
})
