/**
 * @name sqlite-legacy-migration.ts
 * @description 本地 SQLite 存量库从旧表名/索引/触发器名迁移到 scope 命名规范的幂等迁移。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { DatabaseSync } from 'node:sqlite'

/** 旧表名 → 新 scope 表名（仅 18 张重命名表）。 */
export const LEGACY_TABLE_RENAMES: ReadonlyArray<readonly [oldName: string, newName: string]> = [
  ['operators', 'core_operators'],
  ['users', 'core_users'],
  ['managers', 'admin_managers'],
  ['roles', 'core_roles'],
  ['permissions', 'core_permissions'],
  ['role_permissions', 'core_role_permissions'],
  ['user_roles', 'core_user_roles'],
  ['manager_roles', 'admin_manager_roles'],
  ['refresh_tokens', 'core_refresh_tokens'],
  ['audit_logs', 'core_audit_logs'],
  ['openbot_projects', 'hola_projects'],
  ['openbot_tasks', 'hola_tasks'],
  ['openbot_resources', 'hola_resources'],
  ['ai_providers', 'hola_ai_providers'],
  ['provider_models', 'hola_ai_provider_models'],
  ['skills', 'hola_skills'],
  ['mcp_servers', 'hola_mcp_servers'],
  ['agents', 'hola_agents'],
]

/** 旧索引名：表重命名后 SQLite 会保留旧索引名，由新 schema 重新创建新索引。 */
export const LEGACY_INDEX_NAMES: readonly string[] = [
  'operators_code_uq',
  'operators_status_idx',
  'users_email_uq',
  'users_operator_idx',
  'managers_email_uq',
  'refresh_tokens_hash_uq',
  'refresh_tokens_subject_idx',
  'audit_logs_action_idx',
  'openbot_projects_owner_path_uq',
  'openbot_projects_owner_idx',
  'ai_providers_owner_idx',
  'ai_providers_owner_default_idx',
  'provider_models_provider_model_uq',
  'provider_models_provider_idx',
  'skills_owner_name_uq',
  'mcp_servers_owner_name_uq',
  'agents_owner_name_uq',
  'openbot_tasks_owner_idx',
  'openbot_tasks_project_idx',
  'openbot_resources_owner_idx',
  'openbot_resources_project_idx',
]

/** 旧触发器名：随表重命名被 SQLite 保留旧名，先删除再由新 schema 创建新名。 */
export const LEGACY_TRIGGER_NAMES: readonly string[] = [
  'trg_agents_updated_at',
  'trg_ai_providers_updated_at',
  'trg_managers_updated_at',
  'trg_mcp_servers_updated_at',
  'trg_openbot_projects_updated_at',
  'trg_openbot_resources_updated_at',
  'trg_openbot_tasks_updated_at',
  'trg_operators_updated_at',
  'trg_provider_models_updated_at',
  'trg_skills_updated_at',
  'trg_users_updated_at',
]

function tableExists(database: DatabaseSync, name: string): boolean {
  const row = database
    .prepare(`SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = ? LIMIT 1`)
    .get(name)
  return row !== undefined
}

/**
 * 幂等迁移本地 SQLite 存量库：旧表存在且新表不存在时执行 RENAME，并清理旧索引/触发器名。
 * 新 schema 随后由调用方执行 `SQLITE_SCHEMA_STATEMENTS` 创建新索引与触发器。
 *
 * @param database 已打开的 SQLite 数据库连接
 */
export function migrateLegacySqliteNames(database: DatabaseSync): void {
  for (const [oldName, newName] of LEGACY_TABLE_RENAMES) {
    if (!tableExists(database, oldName) || tableExists(database, newName)) continue
    database.exec(`ALTER TABLE \`${oldName}\` RENAME TO \`${newName}\``)
  }
  for (const name of LEGACY_INDEX_NAMES) {
    database.exec(`DROP INDEX IF EXISTS \`${name}\``)
  }
  for (const name of LEGACY_TRIGGER_NAMES) {
    database.exec(`DROP TRIGGER IF EXISTS \`${name}\``)
  }
}
