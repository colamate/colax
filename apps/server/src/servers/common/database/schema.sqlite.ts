/**
 * @name schema.sqlite.ts
 * @description SQLite 会话与产品数据表定义，与 MySQL schema 字段映射保持一致。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { sql } from 'drizzle-orm'
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

const NOW_MS = sql`(unixepoch() * 1000)`

const timestamps = {
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
}

export const operators = sqliteTable(
  'core_operators',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    contactName: text('contact_name'),
    contactEmail: text('contact_email'),
    contactPhone: text('contact_phone'),
    description: text('description'),
    status: text('status').$type<'active' | 'disabled'>().notNull().default('active'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('core_operators_code_uq').on(table.code),
    index('core_operators_status_idx').on(table.status),
  ],
)

export const users = sqliteTable(
  'core_users',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    displayName: text('display_name').notNull(),
    avatarUrl: text('avatar_url'),
    status: text('status').$type<'active' | 'disabled'>().notNull().default('active'),
    operatorId: text('operator_id').references(() => operators.id, { onDelete: 'set null' }),
    emailVerifiedAt: integer('email_verified_at', { mode: 'timestamp_ms' }),
    lastLoginAt: integer('last_login_at', { mode: 'timestamp_ms' }),
    /** 个人中心资料字段；经历以 JSON 文本保存，与 MySQL/D1 保持同形。 */
    githubUrl: text('github_url'),
    country: text('country'),
    workExperience: text('work_experience'),
    education: text('education'),
    bio: text('bio'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('core_users_email_uq').on(table.email),
    index('core_users_operator_idx').on(table.operatorId),
  ],
)

/** 邮箱验证码与验证链接的一次性凭据。 */
export const emailVerifications = sqliteTable(
  'core_email_verifications',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    purpose: text('purpose').$type<'register' | 'change_email'>().notNull(),
    codeHash: text('code_hash').notNull(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    attempts: integer('attempts').notNull().default(0),
    consumedAt: integer('consumed_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  },
  (table) => [
    index('core_email_verifications_email_idx').on(table.email),
    index('core_email_verifications_user_idx').on(table.userId),
  ],
)

/** Google / GitHub 身份与产品用户的绑定关系。 */
export const oauthIdentities = sqliteTable(
  'core_oauth_identities',
  {
    id: text('id').primaryKey(),
    provider: text('provider').$type<'google' | 'github'>().notNull(),
    providerUserId: text('provider_user_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('core_oauth_identities_provider_user_uq').on(table.provider, table.providerUserId),
    uniqueIndex('core_oauth_identities_provider_owner_uq').on(table.provider, table.userId),
  ],
)

/** OAuth 登录回调后交给前端换取 tokens 的一次性票据。 */
export const oauthTickets = sqliteTable(
  'core_oauth_tickets',
  {
    id: text('id').primaryKey(),
    tokenHash: text('token_hash').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    consumedAt: integer('consumed_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  },
  (table) => [uniqueIndex('core_oauth_tickets_hash_uq').on(table.tokenHash)],
)

export const managers = sqliteTable(
  'admin_managers',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    displayName: text('display_name').notNull(),
    status: text('status').$type<'active' | 'disabled'>().notNull().default('active'),
    lastLoginAt: integer('last_login_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (table) => [uniqueIndex('admin_managers_email_uq').on(table.email)],
)

export const roles = sqliteTable('core_roles', {
  code: text('code').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  scope: text('scope').$type<'user' | 'manager' | 'both'>().notNull().default('both'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
})

export const permissions = sqliteTable('core_permissions', {
  code: text('code').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
})

export const rolePermissions = sqliteTable(
  'core_role_permissions',
  {
    roleCode: text('role_code')
      .notNull()
      .references(() => roles.code, { onDelete: 'cascade' }),
    permissionCode: text('permission_code')
      .notNull()
      .references(() => permissions.code, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.roleCode, table.permissionCode] })],
)

export const userRoles = sqliteTable(
  'core_user_roles',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roleCode: text('role_code')
      .notNull()
      .references(() => roles.code, { onDelete: 'cascade' }),
    assignedAt: integer('assigned_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  },
  (table) => [primaryKey({ columns: [table.userId, table.roleCode] })],
)

export const managerRoles = sqliteTable(
  'admin_manager_roles',
  {
    managerId: text('manager_id')
      .notNull()
      .references(() => managers.id, { onDelete: 'cascade' }),
    roleCode: text('role_code')
      .notNull()
      .references(() => roles.code, { onDelete: 'cascade' }),
    assignedAt: integer('assigned_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  },
  (table) => [primaryKey({ columns: [table.managerId, table.roleCode] })],
)

export const refreshTokens = sqliteTable(
  'core_refresh_tokens',
  {
    id: text('id').primaryKey(),
    subjectKind: text('subject_kind').$type<'user' | 'manager'>().notNull(),
    subjectId: text('subject_id').notNull(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    revokedAt: integer('revoked_at', { mode: 'timestamp_ms' }),
    userAgent: text('user_agent'),
    ip: text('ip'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  },
  (table) => [
    uniqueIndex('core_refresh_tokens_hash_uq').on(table.tokenHash),
    index('core_refresh_tokens_subject_idx').on(table.subjectKind, table.subjectId),
  ],
)

export const auditLogs = sqliteTable(
  'core_audit_logs',
  {
    id: text('id').primaryKey(),
    actorKind: text('actor_kind').$type<'user' | 'manager' | 'system'>().notNull(),
    actorId: text('actor_id'),
    action: text('action').notNull(),
    targetKind: text('target_kind'),
    targetId: text('target_id'),
    metadata: text('metadata', { mode: 'json' }).$type<Record<string, unknown>>(),
    ip: text('ip'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  },
  (table) => [index('core_audit_logs_action_idx').on(table.action, table.createdAt)],
)

export const openbotProjects = sqliteTable(
  'hola_projects',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    path: text('path').notNull(),
    description: text('description'),
    status: text('status').$type<'active' | 'archived'>().notNull().default('active'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('hola_projects_owner_path_uq').on(table.ownerId, table.path),
    index('hola_projects_owner_idx').on(table.ownerId, table.updatedAt),
  ],
)

export const holaWorkspaces = sqliteTable(
  'hola_workspaces',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    path: text('path').notNull(),
    parentPath: text('parent_path'),
    kind: text('kind').$type<'personal' | 'directory' | 'session'>().notNull().default('directory'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('hola_workspaces_owner_path_uq').on(table.ownerId, table.path),
    index('hola_workspaces_owner_parent_idx').on(table.ownerId, table.parentPath),
  ],
)

export const holaSessions = sqliteTable(
  'hola_sessions',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    providerKind: text('provider_kind'),
    model: text('model'),
    reasoningEffort: text('reasoning_effort'),
    contextWindow: integer('context_window'),
    maxOutput: integer('max_output'),
    projectId: text('project_id').references(() => openbotProjects.id, { onDelete: 'set null' }),
    workspaceDir: text('workspace_dir'),
    permissionPreset: text('permission_preset').$type<
      'read-only' | 'workspace-write' | 'full-access'
    >(),
    planMode: integer('plan_mode', { mode: 'boolean' }).notNull().default(false),
    planDocument: text('plan_document'),
    planStatus: text('plan_status').$type<'pending' | 'approved' | 'rejected' | 'dismissed'>(),
    goalText: text('goal_text'),
    goalStatus: text('goal_status').$type<'active' | 'paused'>(),
    status: text('status').$type<'active' | 'archived'>().notNull().default('active'),
    pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (table) => [
    index('hola_sessions_owner_idx').on(table.ownerId, table.updatedAt),
    index('hola_sessions_project_idx').on(table.projectId),
    index('hola_sessions_owner_deleted_idx').on(table.ownerId, table.deletedAt),
  ],
)

export const holaSessionEvents = sqliteTable(
  'hola_session_events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    sessionId: text('session_id')
      .notNull()
      .references(() => holaSessions.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    type: text('type').notNull(),
    payload: text('payload', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  },
  (table) => [uniqueIndex('hola_session_events_seq_uq').on(table.sessionId, table.seq)],
)

export const aiProviders = sqliteTable(
  'hola_ai_providers',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id').references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<'openai' | 'anthropic' | 'deepseek' | 'custom'>().notNull(),
    label: text('label').notNull(),
    baseUrl: text('base_url'),
    apiKeyCipher: text('api_key_cipher'),
    model: text('model'),
    contextWindow: integer('context_window'),
    maxOutput: integer('max_output'),
    reasoning: integer('reasoning', { mode: 'boolean' }).notNull().default(false),
    apiKeyEnv: text('api_key_env'),
    vendorId: text('vendor_id'),
    compat: text('compat', { mode: 'json' }).$type<Record<string, unknown>>(),
    priority: integer('priority').notNull().default(0),
    isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    ...timestamps,
  },
  (table) => [
    index('hola_ai_providers_owner_idx').on(table.ownerId, table.kind),
    index('hola_ai_providers_owner_default_idx').on(table.ownerId, table.isDefault),
  ],
)

export const providerModels = sqliteTable(
  'hola_ai_provider_models',
  {
    id: text('id').primaryKey(),
    providerId: text('provider_id')
      .notNull()
      .references(() => aiProviders.id, { onDelete: 'cascade' }),
    model: text('model').notNull(),
    position: integer('position').notNull().default(0),
    contextWindow: integer('context_window'),
    maxOutput: integer('max_output'),
    inputPrice: real('input_price'),
    outputPrice: real('output_price'),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    modalities: text('modalities', { mode: 'json' }).$type<string[]>(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('hola_ai_provider_models_provider_model_uq').on(table.providerId, table.model),
    index('hola_ai_provider_models_provider_idx').on(table.providerId, table.position),
  ],
)

export const skills = sqliteTable(
  'hola_skills',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    source: text('source').$type<'builtin' | 'local' | 'registry'>().notNull().default('local'),
    config: text('config', { mode: 'json' }).$type<Record<string, unknown>>(),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    description: text('description').notNull().default(''),
    version: text('version').notNull().default('0.0.0'),
    sourceUrl: text('source_url'),
    checksum: text('checksum'),
    manifest: text('manifest', { mode: 'json' }).$type<Record<string, unknown>>(),
    status: text('status').notNull().default('installed'),
    statusMessage: text('status_message'),
    runtimeCapabilities: text('runtime_capabilities', { mode: 'json' }).$type<string[]>(),
    installedAt: integer('installed_at', { mode: 'timestamp_ms' }),
    syncedAt: integer('synced_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (table) => [uniqueIndex('hola_skills_owner_name_uq').on(table.ownerId, table.name)],
)

export const mcpServers = sqliteTable(
  'hola_mcp_servers',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    transport: text('transport').$type<'stdio' | 'streamable-http'>().notNull(),
    config: text('config', { mode: 'json' }).$type<Record<string, unknown>>(),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    serverName: text('server_name'),
    description: text('description').notNull().default(''),
    version: text('version').notNull().default('0.0.0'),
    sourceUrl: text('source_url'),
    checksum: text('checksum'),
    manifest: text('manifest', { mode: 'json' }).$type<Record<string, unknown>>(),
    secretsCipher: text('secrets_cipher'),
    status: text('status').notNull().default('probing'),
    statusMessage: text('status_message'),
    toolCount: integer('tool_count').notNull().default(0),
    toolsCache: text('tools_cache', { mode: 'json' }).$type<Array<Record<string, unknown>>>(),
    lastProbeAt: integer('last_probe_at', { mode: 'timestamp_ms' }),
    runtimeCapabilities: text('runtime_capabilities', { mode: 'json' }).$type<string[]>(),
    installedAt: integer('installed_at', { mode: 'timestamp_ms' }),
    syncedAt: integer('synced_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('hola_mcp_servers_owner_name_uq').on(table.ownerId, table.name),
    index('hola_mcp_servers_owner_server_idx').on(table.ownerId, table.serverName),
  ],
)

export const agents = sqliteTable(
  'hola_agents',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    config: text('config', { mode: 'json' }).$type<Record<string, unknown>>(),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    ...timestamps,
  },
  (table) => [uniqueIndex('hola_agents_owner_name_uq').on(table.ownerId, table.name)],
)

export const openbotTasks = sqliteTable(
  'hola_tasks',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    projectId: text('project_id').references(() => openbotProjects.id, { onDelete: 'set null' }),
    assigneeAgentId: text('assignee_agent_id').references(() => agents.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    description: text('description'),
    status: text('status').$type<'todo' | 'doing' | 'done' | 'blocked'>().notNull().default('todo'),
    priority: text('priority').$type<'low' | 'medium' | 'high'>().notNull().default('medium'),
    dueAt: integer('due_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (table) => [
    index('hola_tasks_owner_idx').on(table.ownerId, table.status),
    index('hola_tasks_project_idx').on(table.projectId),
  ],
)

export const openbotResources = sqliteTable(
  'hola_resources',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    projectId: text('project_id').references(() => openbotProjects.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    kind: text('kind').$type<'file' | 'link' | 'note'>().notNull().default('file'),
    location: text('location').notNull(),
    description: text('description'),
    ...timestamps,
  },
  (table) => [
    index('hola_resources_owner_idx').on(table.ownerId, table.kind),
    index('hola_resources_project_idx').on(table.projectId),
  ],
)

export const holaSessionAgents = sqliteTable(
  'hola_session_agents',
  {
    sessionId: text('session_id')
      .notNull()
      .references(() => holaSessions.id, { onDelete: 'cascade' }),
    agentId: text('agent_id')
      .notNull()
      .references(() => agents.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  },
  (table) => [primaryKey({ columns: [table.sessionId, table.agentId] })],
)

export const holaAutomations = sqliteTable(
  'hola_automations',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    prompt: text('prompt').notNull(),
    intervalMinutes: integer('interval_minutes').notNull(),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    lastRunAt: integer('last_run_at', { mode: 'timestamp_ms' }),
    nextRunAt: integer('next_run_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (table) => [index('hola_automations_owner_idx').on(table.ownerId, table.updatedAt)],
)

export const holaAutomationRuns = sqliteTable(
  'hola_automation_runs',
  {
    id: text('id').primaryKey(),
    automationId: text('automation_id')
      .notNull()
      .references(() => holaAutomations.id, { onDelete: 'cascade' }),
    status: text('status').$type<'success' | 'error'>().notNull().default('success'),
    message: text('message'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  },
  (table) => [index('hola_automation_runs_automation_idx').on(table.automationId, table.createdAt)],
)

export const holaSessionFiles = sqliteTable(
  'hola_session_files',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id')
      .notNull()
      .references(() => holaSessions.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    mimeType: text('mime_type').notNull(),
    size: integer('size').notNull(),
    content: text('content').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  },
  (table) => [index('hola_session_files_session_idx').on(table.sessionId)],
)

export const holaSessionAttachments = sqliteTable(
  'hola_session_attachments',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id')
      .notNull()
      .references(() => holaSessions.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    path: text('path').notNull(),
    kind: text('kind').$type<'file' | 'image' | 'link'>().notNull().default('file'),
    size: integer('size'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  },
  (table) => [index('hola_session_attachments_session_idx').on(table.sessionId)],
)

import { relations } from 'drizzle-orm'

export const usersRelations = relations(users, ({ many }) => ({
  userRoles: many(userRoles),
  sessions: many(holaSessions),
}))

export const userRolesRelations = relations(userRoles, ({ one }) => ({
  user: one(users, { fields: [userRoles.userId], references: [users.id] }),
  role: one(roles, { fields: [userRoles.roleCode], references: [roles.code] }),
}))

export const managersRelations = relations(managers, ({ many }) => ({
  managerRoles: many(managerRoles),
}))

export const managerRolesRelations = relations(managerRoles, ({ one }) => ({
  manager: one(managers, { fields: [managerRoles.managerId], references: [managers.id] }),
  role: one(roles, { fields: [managerRoles.roleCode], references: [roles.code] }),
}))

export const rolesRelations = relations(roles, ({ many }) => ({
  rolePermissions: many(rolePermissions),
}))

export const rolePermissionsRelations = relations(rolePermissions, ({ one }) => ({
  role: one(roles, { fields: [rolePermissions.roleCode], references: [roles.code] }),
  permission: one(permissions, {
    fields: [rolePermissions.permissionCode],
    references: [permissions.code],
  }),
}))

/** Hub 官方验证资产目录：与 MySQL 同字段、同约束。 */
export const hubAssets = sqliteTable(
  'hub_assets',
  {
    id: text('id').primaryKey(),
    kind: text('kind').$type<'agent' | 'skill' | 'mcp' | 'template'>().notNull(),
    name: text('name').notNull(),
    displayName: text('display_name').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull().default('general'),
    tags: text('tags', { mode: 'json' }).$type<string[]>().notNull(),
    version: text('version').notNull().default('1.0.0'),
    manifest: text('manifest', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
    sourceUrl: text('source_url'),
    checksum: text('checksum'),
    capabilities: text('capabilities', { mode: 'json' }).$type<string[]>().notNull(),
    surface: text('surface').$type<'cloud' | 'desktop' | 'both'>().notNull().default('both'),
    verificationLevel: text('verification_level')
      .$type<'official' | 'verified' | 'experimental'>()
      .notNull()
      .default('experimental'),
    status: text('status')
      .$type<'draft' | 'pending_review' | 'published' | 'rejected' | 'deprecated'>()
      .notNull()
      .default('draft'),
    reviewNote: text('review_note'),
    installCount: integer('install_count').notNull().default(0),
    publishedAt: integer('published_at', { mode: 'timestamp_ms' }),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('hub_assets_kind_name_uq').on(table.kind, table.name),
    index('hub_assets_status_kind_idx').on(table.status, table.kind, table.updatedAt),
    index('hub_assets_author_idx').on(table.authorId),
  ],
)

export const hubAssetVersions = sqliteTable(
  'hub_asset_versions',
  {
    id: text('id').primaryKey(),
    assetId: text('asset_id')
      .notNull()
      .references(() => hubAssets.id, { onDelete: 'cascade' }),
    version: text('version').notNull(),
    manifest: text('manifest', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
    checksum: text('checksum'),
    changelog: text('changelog'),
    publishedAt: integer('published_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  },
  (table) => [uniqueIndex('hub_asset_versions_asset_version_uq').on(table.assetId, table.version)],
)

export const hubAssetReviews = sqliteTable(
  'hub_asset_reviews',
  {
    id: text('id').primaryKey(),
    assetId: text('asset_id')
      .notNull()
      .references(() => hubAssets.id, { onDelete: 'cascade' }),
    versionId: text('version_id')
      .notNull()
      .references(() => hubAssetVersions.id, { onDelete: 'cascade' }),
    reviewerId: text('reviewer_id')
      .notNull()
      .references(() => managers.id, { onDelete: 'cascade' }),
    decision: text('decision').$type<'approve' | 'reject'>().notNull(),
    comment: text('comment'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  },
  (table) => [index('hub_asset_reviews_asset_idx').on(table.assetId, table.createdAt)],
)

export const hubInstallations = sqliteTable(
  'hub_installations',
  {
    id: text('id').primaryKey(),
    assetId: text('asset_id')
      .notNull()
      .references(() => hubAssets.id, { onDelete: 'cascade' }),
    versionId: text('version_id')
      .notNull()
      .references(() => hubAssetVersions.id, { onDelete: 'cascade' }),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetKind: text('target_kind').notNull(),
    targetId: text('target_id').notNull(),
    installedVersion: text('installed_version').notNull(),
    syncedAt: integer('synced_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('hub_installations_owner_asset_uq').on(table.ownerId, table.assetId),
    index('hub_installations_owner_idx').on(table.ownerId, table.updatedAt),
    index('hub_installations_asset_idx').on(table.assetId),
  ],
)

export const hubRequirements = sqliteTable(
  'hub_requirements',
  {
    id: text('id').primaryKey(),
    platform: text('platform').$type<'hola' | 'hub'>().notNull(),
    module: text('module').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    status: text('status')
      .$type<'open' | 'triaged' | 'planned' | 'in_progress' | 'released' | 'declined'>()
      .notNull()
      .default('open'),
    priority: text('priority').$type<'p0' | 'p1' | 'p2' | 'p3'>().notNull().default('p2'),
    prdRef: text('prd_ref'),
    submitterId: text('submitter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    assigneeId: text('assignee_id').references(() => managers.id, { onDelete: 'set null' }),
    voteCount: integer('vote_count').notNull().default(0),
    closedAt: integer('closed_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (table) => [
    index('hub_requirements_board_idx').on(table.platform, table.status, table.priority),
    index('hub_requirements_submitter_idx').on(table.submitterId),
    index('hub_requirements_updated_idx').on(table.updatedAt),
  ],
)

export const hubRequirementVotes = sqliteTable(
  'hub_requirement_votes',
  {
    requirementId: text('requirement_id')
      .notNull()
      .references(() => hubRequirements.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  },
  (table) => [primaryKey({ columns: [table.requirementId, table.userId] })],
)

export const hubRequirementComments = sqliteTable(
  'hub_requirement_comments',
  {
    id: text('id').primaryKey(),
    requirementId: text('requirement_id')
      .notNull()
      .references(() => hubRequirements.id, { onDelete: 'cascade' }),
    authorId: text('author_id').notNull(),
    authorRole: text('author_role').$type<'user' | 'manager'>().notNull(),
    body: text('body').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(NOW_MS),
  },
  (table) => [index('hub_requirement_comments_req_idx').on(table.requirementId, table.createdAt)],
)

export const holaTemplates = sqliteTable(
  'hola_templates',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    scene: text('scene').$type<'dev' | 'work' | 'study' | 'fun'>().notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    manifest: text('manifest', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
    prompt: text('prompt').notNull(),
    variables: text('variables', { mode: 'json' }).$type<string[]>().notNull(),
    recommendedModel: text('recommended_model'),
    assetRefs: text('asset_refs', { mode: 'json' }).$type<string[]>().notNull(),
    permissionPreset: text('permission_preset'),
    source: text('source').$type<'builtin' | 'user' | 'hub'>().notNull().default('builtin'),
    hubAssetId: text('hub_asset_id'),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('hola_templates_owner_scene_name_uq').on(table.ownerId, table.scene, table.name),
    index('hola_templates_owner_scene_idx').on(table.ownerId, table.scene),
  ],
)
