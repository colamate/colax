/**
 * @name schema.ts
 * @description Registered product-side users (Hola).
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { relations } from 'drizzle-orm'
import {
  bigint,
  boolean,
  char,
  customType,
  decimal,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core'

const longText = customType<{ data: string; driverData: string }>({
  dataType() {
    return 'longtext'
  },
})

const timestamps = {
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
}

/** 运营商：管理端维护的运营主体，Hola 用户可归属到某个运营商。 */
export const operators = mysqlTable(
  'core_operators',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    code: varchar('code', { length: 64 }).notNull(),
    name: varchar('name', { length: 128 }).notNull(),
    contactName: varchar('contact_name', { length: 64 }),
    contactEmail: varchar('contact_email', { length: 254 }),
    contactPhone: varchar('contact_phone', { length: 32 }),
    description: varchar('description', { length: 255 }),
    status: mysqlEnum('status', ['active', 'disabled']).notNull().default('active'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('core_operators_code_uq').on(table.code),
    index('core_operators_status_idx').on(table.status),
  ],
)

/** Registered product-side users (Hola). */
export const users = mysqlTable(
  'core_users',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    email: varchar('email', { length: 254 }).notNull(),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 64 }).notNull(),
    avatarUrl: varchar('avatar_url', { length: 512 }),
    status: mysqlEnum('status', ['active', 'disabled']).notNull().default('active'),
    /** 所属运营商；null 表示未归属，删除运营商时自动解除关联。 */
    operatorId: varchar('operator_id', { length: 36 }).references(() => operators.id, {
      onDelete: 'set null',
    }),
    emailVerifiedAt: timestamp('email_verified_at'),
    lastLoginAt: timestamp('last_login_at'),
    /** 个人中心资料字段；经历以 JSON 文本保存，与 SQLite/D1 保持同形。 */
    githubUrl: varchar('github_url', { length: 512 }),
    country: varchar('country', { length: 100 }),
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
export const emailVerifications = mysqlTable(
  'core_email_verifications',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    email: varchar('email', { length: 254 }).notNull(),
    userId: varchar('user_id', { length: 36 }).references(() => users.id, { onDelete: 'cascade' }),
    purpose: mysqlEnum('purpose', ['register', 'change_email']).notNull(),
    codeHash: varchar('code_hash', { length: 255 }).notNull(),
    tokenHash: varchar('token_hash', { length: 255 }).notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    attempts: int('attempts').notNull().default(0),
    consumedAt: timestamp('consumed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('core_email_verifications_email_idx').on(table.email),
    index('core_email_verifications_user_idx').on(table.userId),
  ],
)

/** Google / GitHub 身份与产品用户的绑定关系。 */
export const oauthIdentities = mysqlTable(
  'core_oauth_identities',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    provider: mysqlEnum('provider', ['google', 'github']).notNull(),
    providerUserId: varchar('provider_user_id', { length: 255 }).notNull(),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    email: varchar('email', { length: 254 }).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('core_oauth_identities_provider_user_uq').on(table.provider, table.providerUserId),
    uniqueIndex('core_oauth_identities_provider_owner_uq').on(table.provider, table.userId),
  ],
)

/** OAuth 登录回调后交给前端换取 tokens 的一次性票据。 */
export const oauthTickets = mysqlTable(
  'core_oauth_tickets',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    tokenHash: varchar('token_hash', { length: 255 }).notNull(),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at').notNull(),
    consumedAt: timestamp('consumed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('core_oauth_tickets_hash_uq').on(table.tokenHash)],
)

/** Admin-side accounts (Manager). */
export const managers = mysqlTable(
  'admin_managers',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    email: varchar('email', { length: 254 }).notNull(),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 64 }).notNull(),
    status: mysqlEnum('status', ['active', 'disabled']).notNull().default('active'),
    lastLoginAt: timestamp('last_login_at'),
    ...timestamps,
  },
  (table) => [uniqueIndex('admin_managers_email_uq').on(table.email)],
)

export const roles = mysqlTable('core_roles', {
  code: varchar('code', { length: 64 }).primaryKey(),
  name: varchar('name', { length: 128 }).notNull(),
  description: varchar('description', { length: 255 }),
  scope: mysqlEnum('scope', ['user', 'manager', 'both']).notNull().default('both'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const permissions = mysqlTable('core_permissions', {
  code: varchar('code', { length: 128 }).primaryKey(),
  name: varchar('name', { length: 128 }).notNull(),
  description: varchar('description', { length: 255 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const rolePermissions = mysqlTable(
  'core_role_permissions',
  {
    roleCode: varchar('role_code', { length: 64 })
      .notNull()
      .references(() => roles.code, { onDelete: 'cascade' }),
    permissionCode: varchar('permission_code', { length: 128 })
      .notNull()
      .references(() => permissions.code, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.roleCode, table.permissionCode] })],
)

export const userRoles = mysqlTable(
  'core_user_roles',
  {
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roleCode: varchar('role_code', { length: 64 })
      .notNull()
      .references(() => roles.code, { onDelete: 'cascade' }),
    assignedAt: timestamp('assigned_at').defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.roleCode] })],
)

export const managerRoles = mysqlTable(
  'admin_manager_roles',
  {
    managerId: varchar('manager_id', { length: 36 })
      .notNull()
      .references(() => managers.id, { onDelete: 'cascade' }),
    roleCode: varchar('role_code', { length: 64 })
      .notNull()
      .references(() => roles.code, { onDelete: 'cascade' }),
    assignedAt: timestamp('assigned_at').defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.managerId, table.roleCode] })],
)

/** Opaque refresh tokens, stored as SHA-256 hashes and rotated on use. */
export const refreshTokens = mysqlTable(
  'core_refresh_tokens',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    subjectKind: mysqlEnum('subject_kind', ['user', 'manager']).notNull(),
    subjectId: varchar('subject_id', { length: 36 }).notNull(),
    tokenHash: char('token_hash', { length: 64 }).notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    userAgent: varchar('user_agent', { length: 255 }),
    ip: varchar('ip', { length: 64 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('core_refresh_tokens_hash_uq').on(table.tokenHash),
    index('core_refresh_tokens_subject_idx').on(table.subjectKind, table.subjectId),
  ],
)

export const auditLogs = mysqlTable(
  'core_audit_logs',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    actorKind: mysqlEnum('actor_kind', ['user', 'manager', 'system']).notNull(),
    actorId: varchar('actor_id', { length: 36 }),
    action: varchar('action', { length: 128 }).notNull(),
    targetKind: varchar('target_kind', { length: 64 }),
    targetId: varchar('target_id', { length: 64 }),
    metadata: json('metadata').$type<Record<string, unknown>>(),
    ip: varchar('ip', { length: 64 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('core_audit_logs_action_idx').on(table.action, table.createdAt)],
)

/** OpenBot projects: a named working directory owned by one product user. */
/**
 * 云端用户工作目录：D1 没有持久磁盘，用表记录每用户的个人根目录、
 * 自建工作目录与会话默认目录，路径统一以 `/workspaces/<ownerId>` 为根。
 */
export const holaWorkspaces = mysqlTable(
  'hola_workspaces',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    ownerId: varchar('owner_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 128 }).notNull(),
    // 700 与 hola_projects.path 对齐，保证 (owner_id, path) 唯一索引不超 InnoDB 3072 字节上限。
    path: varchar('path', { length: 700 }).notNull(),
    parentPath: varchar('parent_path', { length: 700 }),
    kind: mysqlEnum('kind', ['personal', 'directory', 'session']).notNull().default('directory'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('hola_workspaces_owner_path_uq').on(table.ownerId, table.path),
    index('hola_workspaces_owner_parent_idx').on(table.ownerId, table.parentPath),
  ],
)

export const openbotProjects = mysqlTable(
  'hola_projects',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    ownerId: varchar('owner_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 128 }).notNull(),
    // 700 而非 1024：`(owner_id, path)` 唯一索引在 utf8mb4 下是 (36 + 700) * 4 = 2944 字节，
    // 仍低于 InnoDB 的 3072 上限；1024 会到 4240 字节，建表直接报 ERROR 1071。
    path: varchar('path', { length: 700 }).notNull(),
    description: varchar('description', { length: 255 }),
    status: mysqlEnum('status', ['active', 'archived']).notNull().default('active'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('hola_projects_owner_path_uq').on(table.ownerId, table.path),
    index('hola_projects_owner_idx').on(table.ownerId, table.updatedAt),
  ],
)

/** Hola conversation metadata. Event payloads live in `hola_session_events`. */
export const holaSessions = mysqlTable(
  'hola_sessions',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    ownerId: varchar('owner_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 255 }).notNull(),
    providerKind: varchar('provider_kind', { length: 32 }),
    model: varchar('model', { length: 128 }),
    /** 会话级推理等级；null 表示跟随模型默认值。 */
    reasoningEffort: varchar('reasoning_effort', { length: 16 }),
    /** 会话级上下文窗口覆盖；null 表示跟随模型目录或供应商默认。 */
    contextWindow: int('context_window', { unsigned: true }),
    /** 会话级最大输出覆盖；null 表示跟随模型目录或供应商默认。 */
    maxOutput: int('max_output', { unsigned: true }),
    projectId: varchar('project_id', { length: 36 }).references(() => openbotProjects.id, {
      onDelete: 'set null',
    }),
    workspaceDir: varchar('workspace_dir', { length: 1024 }),
    /** 会话级权限预设；null 表示沿用新建会话的客户端默认偏好。 */
    permissionPreset: mysqlEnum('permission_preset', [
      'read-only',
      'workspace-write',
      'full-access',
    ]),
    /** 计划模式开关：开启后的助手回复保存为待审阅计划文档。 */
    planMode: boolean('plan_mode').notNull().default(false),
    planDocument: text('plan_document'),
    planStatus: mysqlEnum('plan_status', ['pending', 'approved', 'rejected', 'dismissed']),
    /** 持久化会话目标（Goal）；goalStatus 为 active / paused，清除后置空。 */
    goalText: text('goal_text'),
    goalStatus: mysqlEnum('goal_status', ['active', 'paused']),
    status: mysqlEnum('status', ['active', 'archived']).notNull().default('active'),
    /** 会话置顶：置顶会话在列表中优先于按更新时间排序的普通会话。 */
    pinned: boolean('pinned').notNull().default(false),
    /**
     * 软删除标记：产品会话不物理删除，误删后仍可审计；所有读取都会过滤该字段。
     */
    deletedAt: timestamp('deleted_at'),
    ...timestamps,
  },
  (table) => [
    index('hola_sessions_owner_idx').on(table.ownerId, table.updatedAt),
    index('hola_sessions_project_idx').on(table.projectId),
    index('hola_sessions_owner_deleted_idx').on(table.ownerId, table.deletedAt),
  ],
)

/** Append-only session event log, mirroring the harness `SessionEvent` stream. */
export const holaSessionEvents = mysqlTable(
  'hola_session_events',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    sessionId: varchar('session_id', { length: 36 })
      .notNull()
      .references(() => holaSessions.id, { onDelete: 'cascade' }),
    seq: int('seq', { unsigned: true }).notNull(),
    type: varchar('type', { length: 64 }).notNull(),
    payload: json('payload').$type<Record<string, unknown>>().notNull(),
    // 毫秒精度：轨迹视图用事件时间计算工具耗时，秒级精度会把多数调用压缩成 0。
    createdAt: timestamp('created_at', { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('hola_session_events_seq_uq').on(table.sessionId, table.seq)],
)

/** AI provider credentials; `ownerId` null means a deployment-wide provider. */
export const aiProviders = mysqlTable(
  'hola_ai_providers',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    ownerId: varchar('owner_id', { length: 36 }).references(() => users.id, {
      onDelete: 'cascade',
    }),
    kind: mysqlEnum('kind', ['openai', 'anthropic', 'deepseek', 'custom']).notNull(),
    label: varchar('label', { length: 128 }).notNull(),
    baseUrl: varchar('base_url', { length: 512 }),
    /**
     * API 只写字段。写入前用 AES-GCM 加密，任何响应都不会序列化该列。
     */
    apiKeyCipher: text('api_key_cipher'),
    model: varchar('model', { length: 128 }),
    contextWindow: int('context_window', { unsigned: true }),
    maxOutput: int('max_output', { unsigned: true }),
    /** 配置的模型是否支持推理档位。 */
    reasoning: boolean('reasoning').notNull().default(false),
    /**
     * 服务端环境变量名（`^[A-Z][A-Z0-9_]*$`）：无存储密钥时从该变量读密钥。
     * 解析顺序：存储密钥 > 该变量 > 部署默认；补齐上游“留空用环境认证”。
     */
    apiKeyEnv: varchar('api_key_env', { length: 128 }),
    /**
     * 建档来源的厂商目录 id（如 `moonshotai`）；手动填写为 null。
     * 仅用于回填展示（推理档位/上下文），不参与路由。
     */
    vendorId: varchar('vendor_id', { length: 64 }),
    /**
     * 路由级接线兼容开关（JSON）：只允许 `PiAiCompatProfile` 子集，
     * 写入 `sdk-chat.patch.yml` 的 `compat` 段，解决“地址密钥都对但网关拒收”。
     */
    compat: json('compat').$type<Record<string, unknown>>(),
    /** 多个启用供应商并存时，优先级高者胜出。 */
    priority: int('priority').notNull().default(0),
    isDefault: boolean('is_default').notNull().default(false),
    enabled: boolean('enabled').notNull().default(true),
    ...timestamps,
  },
  (table) => [
    index('hola_ai_providers_owner_idx').on(table.ownerId, table.kind),
    index('hola_ai_providers_owner_default_idx').on(table.ownerId, table.isDefault),
  ],
)

/**
 * 供应商的模型目录：一个供应商 N 个模型，对齐上游“模型”一节。
 * `model` 为请求 id；`position` 决定选择器顺序；默认模型为 `hola_ai_providers.model`。
 */
export const providerModels = mysqlTable(
  'hola_ai_provider_models',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    providerId: varchar('provider_id', { length: 36 })
      .notNull()
      .references(() => aiProviders.id, { onDelete: 'cascade' }),
    model: varchar('model', { length: 128 }).notNull(),
    position: int('position').notNull().default(0),
    /** 单模型上下文覆盖；null 时用供应商级 `context_window`。 */
    contextWindow: int('context_window', { unsigned: true }),
    /** 单模型最大输出覆盖；null 时用供应商级 `max_output`。 */
    maxOutput: int('max_output', { unsigned: true }),
    /** 单模型输入价格（USD / 百万 tokens）；null 表示未设置。 */
    inputPrice: decimal('input_price', { precision: 10, scale: 4, mode: 'number' }),
    /** 单模型输出价格（USD / 百万 tokens）；null 表示未设置。 */
    outputPrice: decimal('output_price', { precision: 10, scale: 4, mode: 'number' }),
    /** 模型是否可被会话选择；默认启用，停用后不会出现在选择器。 */
    enabled: boolean('enabled').notNull().default(true),
    /** 模型支持的输入类型（文本/图片/视频/音频）；null 视为仅文本。 */
    modalities: json('modalities').$type<string[]>(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('hola_ai_provider_models_provider_model_uq').on(table.providerId, table.model),
    index('hola_ai_provider_models_provider_idx').on(table.providerId, table.position),
  ],
)

export const skills = mysqlTable(
  'hola_skills',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    ownerId: varchar('owner_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 128 }).notNull(),
    source: mysqlEnum('source', ['builtin', 'local', 'registry']).notNull().default('local'),
    config: json('config').$type<Record<string, unknown>>(),
    enabled: boolean('enabled').notNull().default(true),
    description: varchar('description', { length: 512 }).notNull().default(''),
    version: varchar('version', { length: 64 }).notNull().default('0.0.0'),
    sourceUrl: text('source_url'),
    checksum: varchar('checksum', { length: 64 }),
    manifest: json('manifest').$type<Record<string, unknown>>(),
    status: varchar('status', { length: 32 }).notNull().default('installed'),
    statusMessage: text('status_message'),
    runtimeCapabilities: json('runtime_capabilities').$type<string[]>(),
    installedAt: timestamp('installed_at'),
    syncedAt: timestamp('synced_at'),
    ...timestamps,
  },
  (table) => [uniqueIndex('hola_skills_owner_name_uq').on(table.ownerId, table.name)],
)

export const mcpServers = mysqlTable(
  'hola_mcp_servers',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    ownerId: varchar('owner_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 128 }).notNull(),
    transport: mysqlEnum('transport', ['stdio', 'streamable-http']).notNull(),
    config: json('config').$type<Record<string, unknown>>(),
    enabled: boolean('enabled').notNull().default(true),
    serverName: varchar('server_name', { length: 64 }),
    description: varchar('description', { length: 512 }).notNull().default(''),
    version: varchar('version', { length: 64 }).notNull().default('0.0.0'),
    sourceUrl: text('source_url'),
    checksum: varchar('checksum', { length: 64 }),
    manifest: json('manifest').$type<Record<string, unknown>>(),
    secretsCipher: text('secrets_cipher'),
    status: varchar('status', { length: 32 }).notNull().default('probing'),
    statusMessage: text('status_message'),
    toolCount: int('tool_count').notNull().default(0),
    toolsCache: json('tools_cache').$type<Array<Record<string, unknown>>>(),
    lastProbeAt: timestamp('last_probe_at'),
    runtimeCapabilities: json('runtime_capabilities').$type<string[]>(),
    installedAt: timestamp('installed_at'),
    syncedAt: timestamp('synced_at'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('hola_mcp_servers_owner_name_uq').on(table.ownerId, table.name),
    index('hola_mcp_servers_owner_server_idx').on(table.ownerId, table.serverName),
  ],
)

export const agents = mysqlTable(
  'hola_agents',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    ownerId: varchar('owner_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 128 }).notNull(),
    description: varchar('description', { length: 255 }),
    config: json('config').$type<Record<string, unknown>>(),
    enabled: boolean('enabled').notNull().default(true),
    ...timestamps,
  },
  (table) => [uniqueIndex('hola_agents_owner_name_uq').on(table.ownerId, table.name)],
)

/** OpenBot tasks: lightweight work items scoped to a project and optional agent. */
export const openbotTasks = mysqlTable(
  'hola_tasks',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    ownerId: varchar('owner_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    projectId: varchar('project_id', { length: 36 }).references(() => openbotProjects.id, {
      onDelete: 'set null',
    }),
    assigneeAgentId: varchar('assignee_agent_id', { length: 36 }).references(() => agents.id, {
      onDelete: 'set null',
    }),
    title: varchar('title', { length: 255 }).notNull(),
    description: text('description'),
    status: mysqlEnum('status', ['todo', 'doing', 'done', 'blocked']).notNull().default('todo'),
    priority: mysqlEnum('priority', ['low', 'medium', 'high']).notNull().default('medium'),
    dueAt: timestamp('due_at'),
    ...timestamps,
  },
  (table) => [
    index('hola_tasks_owner_idx').on(table.ownerId, table.status),
    index('hola_tasks_project_idx').on(table.projectId),
  ],
)

/** OpenBot resources: file paths, links and notes attached to a project. */
export const openbotResources = mysqlTable(
  'hola_resources',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    ownerId: varchar('owner_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    projectId: varchar('project_id', { length: 36 }).references(() => openbotProjects.id, {
      onDelete: 'set null',
    }),
    name: varchar('name', { length: 128 }).notNull(),
    kind: mysqlEnum('kind', ['file', 'link', 'note']).notNull().default('file'),
    location: varchar('location', { length: 1024 }).notNull(),
    description: varchar('description', { length: 255 }),
    ...timestamps,
  },
  (table) => [
    index('hola_resources_owner_idx').on(table.ownerId, table.kind),
    index('hola_resources_project_idx').on(table.projectId),
  ],
)

/** Session members: the agents (agent presets) a product session runs with. */
export const holaSessionAgents = mysqlTable(
  'hola_session_agents',
  {
    sessionId: varchar('session_id', { length: 36 })
      .notNull()
      .references(() => holaSessions.id, { onDelete: 'cascade' }),
    agentId: varchar('agent_id', { length: 36 })
      .notNull()
      .references(() => agents.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.sessionId, table.agentId] })],
)

/** Session attachments: references only; file bytes stay on disk. */
/** Product-level scheduled automation rules (Host Schedule integration extends execution). */
export const holaAutomations = mysqlTable(
  'hola_automations',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    ownerId: varchar('owner_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 255 }).notNull(),
    prompt: text('prompt').notNull(),
    intervalMinutes: int('interval_minutes', { unsigned: true }).notNull(),
    enabled: boolean('enabled').notNull().default(true),
    lastRunAt: timestamp('last_run_at'),
    nextRunAt: timestamp('next_run_at'),
    ...timestamps,
  },
  (table) => [index('hola_automations_owner_idx').on(table.ownerId, table.updatedAt)],
)

export const holaAutomationRuns = mysqlTable(
  'hola_automation_runs',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    automationId: varchar('automation_id', { length: 36 })
      .notNull()
      .references(() => holaAutomations.id, { onDelete: 'cascade' }),
    status: mysqlEnum('status', ['success', 'error']).notNull().default('success'),
    message: text('message'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('hola_automation_runs_automation_idx').on(table.automationId, table.createdAt)],
)

/** Uploaded attachment bytes stored per session; content is base64 for portability. */
export const holaSessionFiles = mysqlTable(
  'hola_session_files',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    sessionId: varchar('session_id', { length: 36 })
      .notNull()
      .references(() => holaSessions.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    mimeType: varchar('mime_type', { length: 128 }).notNull(),
    size: int('size', { unsigned: true }).notNull(),
    content: longText('content').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('hola_session_files_session_idx').on(table.sessionId)],
)

export const holaSessionAttachments = mysqlTable(
  'hola_session_attachments',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    sessionId: varchar('session_id', { length: 36 })
      .notNull()
      .references(() => holaSessions.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    path: varchar('path', { length: 1024 }).notNull(),
    kind: mysqlEnum('kind', ['file', 'image', 'link']).notNull().default('file'),
    size: bigint('size', { mode: 'number', unsigned: true }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('hola_session_attachments_session_idx').on(table.sessionId)],
)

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

/** Hub 官方验证资产目录：Agent / Skill / MCP / Template 的发布与生命周期。 */
export const hubAssets = mysqlTable(
  'hub_assets',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    kind: mysqlEnum('kind', ['agent', 'skill', 'mcp', 'template']).notNull(),
    name: varchar('name', { length: 128 }).notNull(),
    displayName: varchar('display_name', { length: 80 }).notNull(),
    description: varchar('description', { length: 500 }).notNull().default(''),
    category: varchar('category', { length: 32 }).notNull().default('general'),
    tags: json('tags').$type<string[]>().notNull(),
    version: varchar('version', { length: 32 }).notNull().default('1.0.0'),
    manifest: json('manifest').$type<Record<string, unknown>>().notNull(),
    sourceUrl: text('source_url'),
    checksum: varchar('checksum', { length: 64 }),
    capabilities: json('capabilities').$type<string[]>().notNull(),
    surface: mysqlEnum('surface', ['cloud', 'desktop', 'both']).notNull().default('both'),
    verificationLevel: mysqlEnum('verification_level', ['official', 'verified', 'experimental'])
      .notNull()
      .default('experimental'),
    status: mysqlEnum('status', ['draft', 'pending_review', 'published', 'rejected', 'deprecated'])
      .notNull()
      .default('draft'),
    reviewNote: text('review_note'),
    installCount: int('install_count').notNull().default(0),
    publishedAt: timestamp('published_at'),
    authorId: varchar('author_id', { length: 36 })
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

/** Hub 资产版本历史：保留每次发布的 manifest、校验和与变更说明。 */
export const hubAssetVersions = mysqlTable(
  'hub_asset_versions',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    assetId: varchar('asset_id', { length: 36 })
      .notNull()
      .references(() => hubAssets.id, { onDelete: 'cascade' }),
    version: varchar('version', { length: 32 }).notNull(),
    manifest: json('manifest').$type<Record<string, unknown>>().notNull(),
    checksum: varchar('checksum', { length: 64 }),
    changelog: text('changelog'),
    publishedAt: timestamp('published_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('hub_asset_versions_asset_version_uq').on(table.assetId, table.version)],
)

/** Hub 资产审核决定与意见；所有审核同时写 core_audit_logs。 */
export const hubAssetReviews = mysqlTable(
  'hub_asset_reviews',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    assetId: varchar('asset_id', { length: 36 })
      .notNull()
      .references(() => hubAssets.id, { onDelete: 'cascade' }),
    versionId: varchar('version_id', { length: 36 })
      .notNull()
      .references(() => hubAssetVersions.id, { onDelete: 'cascade' }),
    reviewerId: varchar('reviewer_id', { length: 36 })
      .notNull()
      .references(() => managers.id, { onDelete: 'cascade' }),
    decision: mysqlEnum('decision', ['approve', 'reject']).notNull(),
    comment: text('comment'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('hub_asset_reviews_asset_idx').on(table.assetId, table.createdAt)],
)

/** 用户安装到个人 hola_* 资产的 Hub 版本关联与升级锁定。 */
export const hubInstallations = mysqlTable(
  'hub_installations',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    assetId: varchar('asset_id', { length: 36 })
      .notNull()
      .references(() => hubAssets.id, { onDelete: 'cascade' }),
    versionId: varchar('version_id', { length: 36 })
      .notNull()
      .references(() => hubAssetVersions.id, { onDelete: 'cascade' }),
    ownerId: varchar('owner_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetKind: varchar('target_kind', { length: 32 }).notNull(),
    targetId: varchar('target_id', { length: 36 }).notNull(),
    installedVersion: varchar('installed_version', { length: 32 }).notNull(),
    syncedAt: timestamp('synced_at'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('hub_installations_owner_asset_uq').on(table.ownerId, table.assetId),
    index('hub_installations_owner_idx').on(table.ownerId, table.updatedAt),
    index('hub_installations_asset_idx').on(table.assetId),
  ],
)

/** Hub / Hola 平台需求池与状态流转。 */
export const hubRequirements = mysqlTable(
  'hub_requirements',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    platform: mysqlEnum('platform', ['hola', 'hub']).notNull(),
    module: varchar('module', { length: 64 }).notNull(),
    title: varchar('title', { length: 120 }).notNull(),
    description: text('description').notNull(),
    status: mysqlEnum('status', [
      'open',
      'triaged',
      'planned',
      'in_progress',
      'released',
      'declined',
    ])
      .notNull()
      .default('open'),
    priority: mysqlEnum('priority', ['p0', 'p1', 'p2', 'p3']).notNull().default('p2'),
    prdRef: varchar('prd_ref', { length: 255 }),
    submitterId: varchar('submitter_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    assigneeId: varchar('assignee_id', { length: 36 }).references(() => managers.id, {
      onDelete: 'set null',
    }),
    voteCount: int('vote_count').notNull().default(0),
    closedAt: timestamp('closed_at'),
    ...timestamps,
  },
  (table) => [
    index('hub_requirements_board_idx').on(table.platform, table.status, table.priority),
    index('hub_requirements_submitter_idx').on(table.submitterId),
    index('hub_requirements_updated_idx').on(table.updatedAt),
  ],
)

/** 需求投票：同一用户同一需求仅一票，再次点击取消。 */
export const hubRequirementVotes = mysqlTable(
  'hub_requirement_votes',
  {
    requirementId: varchar('requirement_id', { length: 36 })
      .notNull()
      .references(() => hubRequirements.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.requirementId, table.userId] })],
)

/** 需求评论与管理员分诊说明。 */
export const hubRequirementComments = mysqlTable(
  'hub_requirement_comments',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    requirementId: varchar('requirement_id', { length: 36 })
      .notNull()
      .references(() => hubRequirements.id, { onDelete: 'cascade' }),
    authorId: varchar('author_id', { length: 36 }).notNull(),
    authorRole: mysqlEnum('author_role', ['user', 'manager']).notNull(),
    body: text('body').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('hub_requirement_comments_req_idx').on(table.requirementId, table.createdAt)],
)

/** 个人场景模版：四场景一键起会话并装配已验证资产。 */
export const holaTemplates = mysqlTable(
  'hola_templates',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    ownerId: varchar('owner_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    scene: mysqlEnum('scene', ['dev', 'work', 'study', 'fun']).notNull(),
    name: varchar('name', { length: 128 }).notNull(),
    description: varchar('description', { length: 500 }).notNull().default(''),
    manifest: json('manifest').$type<Record<string, unknown>>().notNull(),
    prompt: text('prompt').notNull(),
    variables: json('variables').$type<string[]>().notNull(),
    recommendedModel: varchar('recommended_model', { length: 128 }),
    assetRefs: json('asset_refs').$type<string[]>().notNull(),
    permissionPreset: varchar('permission_preset', { length: 32 }),
    source: mysqlEnum('source', ['builtin', 'user', 'hub']).notNull().default('builtin'),
    hubAssetId: varchar('hub_asset_id', { length: 36 }),
    enabled: boolean('enabled').notNull().default(true),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('hola_templates_owner_scene_name_uq').on(table.ownerId, table.scene, table.name),
    index('hola_templates_owner_scene_idx').on(table.ownerId, table.scene),
  ],
)
