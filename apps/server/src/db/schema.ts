import { relations } from 'drizzle-orm'
import {
  bigint,
  boolean,
  char,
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

const timestamps = {
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
}

/** Registered product-side users (Hola). */
export const users = mysqlTable(
  'users',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    email: varchar('email', { length: 254 }).notNull(),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 64 }).notNull(),
    avatarUrl: varchar('avatar_url', { length: 512 }),
    status: mysqlEnum('status', ['active', 'disabled']).notNull().default('active'),
    emailVerifiedAt: timestamp('email_verified_at'),
    lastLoginAt: timestamp('last_login_at'),
    ...timestamps,
  },
  (table) => [uniqueIndex('users_email_uq').on(table.email)],
)

/** Admin-side accounts (Manager). */
export const managers = mysqlTable(
  'managers',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    email: varchar('email', { length: 254 }).notNull(),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 64 }).notNull(),
    status: mysqlEnum('status', ['active', 'disabled']).notNull().default('active'),
    lastLoginAt: timestamp('last_login_at'),
    ...timestamps,
  },
  (table) => [uniqueIndex('managers_email_uq').on(table.email)],
)

export const roles = mysqlTable('roles', {
  code: varchar('code', { length: 64 }).primaryKey(),
  name: varchar('name', { length: 128 }).notNull(),
  description: varchar('description', { length: 255 }),
  scope: mysqlEnum('scope', ['user', 'manager', 'both']).notNull().default('both'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const permissions = mysqlTable('permissions', {
  code: varchar('code', { length: 128 }).primaryKey(),
  name: varchar('name', { length: 128 }).notNull(),
  description: varchar('description', { length: 255 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const rolePermissions = mysqlTable(
  'role_permissions',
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
  'user_roles',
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
  'manager_roles',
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
  'refresh_tokens',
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
    uniqueIndex('refresh_tokens_hash_uq').on(table.tokenHash),
    index('refresh_tokens_subject_idx').on(table.subjectKind, table.subjectId),
  ],
)

export const auditLogs = mysqlTable(
  'audit_logs',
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
  (table) => [index('audit_logs_action_idx').on(table.action, table.createdAt)],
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
    status: mysqlEnum('status', ['active', 'archived']).notNull().default('active'),
    ...timestamps,
  },
  (table) => [index('hola_sessions_owner_idx').on(table.ownerId, table.updatedAt)],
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
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('hola_session_events_seq_uq').on(table.sessionId, table.seq)],
)

/** AI provider credentials; `ownerId` null means a deployment-wide provider. */
export const aiProviders = mysqlTable(
  'ai_providers',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    ownerId: varchar('owner_id', { length: 36 }).references(() => users.id, {
      onDelete: 'cascade',
    }),
    kind: mysqlEnum('kind', ['openai', 'anthropic', 'deepseek', 'custom']).notNull(),
    label: varchar('label', { length: 128 }).notNull(),
    baseUrl: varchar('base_url', { length: 512 }),
    apiKeyCipher: text('api_key_cipher'),
    enabled: boolean('enabled').notNull().default(true),
    ...timestamps,
  },
  (table) => [index('ai_providers_owner_idx').on(table.ownerId, table.kind)],
)

export const skills = mysqlTable(
  'skills',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    ownerId: varchar('owner_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 128 }).notNull(),
    source: mysqlEnum('source', ['builtin', 'local', 'registry']).notNull().default('local'),
    config: json('config').$type<Record<string, unknown>>(),
    enabled: boolean('enabled').notNull().default(true),
    ...timestamps,
  },
  (table) => [uniqueIndex('skills_owner_name_uq').on(table.ownerId, table.name)],
)

export const mcpServers = mysqlTable(
  'mcp_servers',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    ownerId: varchar('owner_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 128 }).notNull(),
    transport: mysqlEnum('transport', ['stdio', 'http', 'sse']).notNull(),
    config: json('config').$type<Record<string, unknown>>(),
    enabled: boolean('enabled').notNull().default(true),
    ...timestamps,
  },
  (table) => [uniqueIndex('mcp_servers_owner_name_uq').on(table.ownerId, table.name)],
)

export const agents = mysqlTable(
  'agents',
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
  (table) => [uniqueIndex('agents_owner_name_uq').on(table.ownerId, table.name)],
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
