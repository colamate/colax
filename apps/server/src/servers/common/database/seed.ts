/**
 * @name seed.ts
 * @description Idempotent seed: roles/permissions are upserted, the admin manager is created once.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { eq, inArray, sql } from 'drizzle-orm'
import { env } from '@common/libs/env.js'
import { db, isSqliteStorage, sqliteRun } from '@common/database/client.js'
import {
  managerRoles,
  managers,
  permissions,
  rolePermissions,
  roles,
} from '@common/database/schema.js'
import { hashPassword } from '@common/libs/password.js'
import { seedOfficialHubAssets } from '@common/database/hub-seed.js'
import { randomUUID } from 'node:crypto'

interface RoleSeed {
  code: string
  name: string
  description: string
  scope: 'user' | 'manager' | 'both'
}

const ROLES: RoleSeed[] = [
  { code: 'user', name: '注册用户', description: '产品端默认角色', scope: 'user' },
  { code: 'super_admin', name: '超级管理员', description: '管理端全部权限', scope: 'manager' },
  { code: 'admin', name: '管理员', description: '管理端日常管理权限', scope: 'manager' },
  { code: 'operator', name: '运营', description: '只读运营权限', scope: 'manager' },
]

const USER_PERMISSIONS = [
  'session:read',
  'session:create',
  'session:delete',
  'provider:manage',
  'extension:manage',
]

const MANAGER_PERMISSIONS = [
  'user:read',
  'user:write',
  'role:read',
  'role:write',
  'manager:read',
  'manager:write',
  'audit:read',
  'provider:read',
  'hola:session:read',
  'operator:read',
  'operator:write',
]

const PERMISSION_NAMES: Record<string, string> = {
  'session:read': '查看会话',
  'session:create': '创建会话',
  'session:delete': '删除会话',
  'provider:manage': '管理 AI 服务商',
  'extension:manage': '管理 Skills / MCP / Agent',
  'user:read': '查看用户',
  'user:write': '编辑/禁用用户',
  'role:read': '查看角色权限',
  'role:write': '编辑角色权限',
  'manager:read': '查看管理员',
  'manager:write': '编辑管理员',
  'audit:read': '查看审计日志',
  'provider:read': '查看全局服务商',
  'hola:session:read': '查看 Hola 会话看板与会话日志',
  'operator:read': '查看运营商',
  'operator:write': '编辑运营商',
}

const ROLE_PERMISSIONS: Record<string, string[]> = {
  user: USER_PERMISSIONS,
  super_admin: [...USER_PERMISSIONS, ...MANAGER_PERMISSIONS],
  admin: MANAGER_PERMISSIONS,
  operator: ['user:read', 'audit:read', 'hola:session:read', 'operator:read'],
}

export interface SeedSummary {
  roles: number
  permissions: number
  managerEmail: string
  managerCreated: boolean
}

/** Idempotent seed: roles/permissions are upserted, the admin manager is created once. */
export async function seedDatabase(): Promise<SeedSummary> {
  for (const role of ROLES) {
    if (isSqliteStorage) {
      sqliteRun(
        `INSERT INTO core_roles (code, name, description, scope) VALUES (?, ?, ?, ?)
         ON CONFLICT(code) DO UPDATE SET
           name = excluded.name,
           description = excluded.description,
           scope = excluded.scope`,
        [role.code, role.name, role.description, role.scope],
      )
    } else {
      await db
        .insert(roles)
        .values(role)
        .onDuplicateKeyUpdate({
          set: { name: role.name, description: role.description, scope: role.scope },
        })
    }
  }

  for (const code of [...USER_PERMISSIONS, ...MANAGER_PERMISSIONS]) {
    const name = PERMISSION_NAMES[code] ?? code
    if (isSqliteStorage) {
      sqliteRun(
        `INSERT INTO core_permissions (code, name) VALUES (?, ?)
         ON CONFLICT(code) DO UPDATE SET name = excluded.name`,
        [code, name],
      )
    } else {
      await db.insert(permissions).values({ code, name }).onDuplicateKeyUpdate({ set: { name } })
    }
  }

  await db.delete(rolePermissions).where(
    inArray(
      rolePermissions.roleCode,
      ROLES.map((r) => r.code),
    ),
  )

  const rolePermissionRows = Object.entries(ROLE_PERMISSIONS).flatMap(([roleCode, codes]) =>
    codes.map((permissionCode) => ({ roleCode, permissionCode })),
  )

  if (rolePermissionRows.length > 0) {
    if (isSqliteStorage) {
      for (const row of rolePermissionRows) {
        sqliteRun(
          `INSERT OR IGNORE INTO core_role_permissions (role_code, permission_code) VALUES (?, ?)`,
          [row.roleCode, row.permissionCode],
        )
      }
    } else {
      await db
        .insert(rolePermissions)
        .values(rolePermissionRows)
        .onDuplicateKeyUpdate({ set: { roleCode: sql`role_code` } })
    }
  }

  const managerEmail = env.SEED_MANAGER_EMAIL.toLowerCase()
  const [existingManager] = await db
    .select({ id: managers.id })
    .from(managers)
    .where(eq(managers.email, managerEmail))
    .limit(1)
  let managerId = existingManager?.id
  let managerCreated = false

  if (!managerId) {
    managerId = randomUUID()
    managerCreated = true

    await db.insert(managers).values({
      id: managerId,
      email: managerEmail,
      passwordHash: await hashPassword(env.SEED_MANAGER_PASSWORD),
      displayName: 'Colax Admin',
    })
  }

  if (isSqliteStorage) {
    sqliteRun(`INSERT OR IGNORE INTO admin_manager_roles (manager_id, role_code) VALUES (?, ?)`, [
      managerId,
      'super_admin',
    ])
  } else {
    await db
      .insert(managerRoles)
      .values({ managerId, roleCode: 'super_admin' })
      .onDuplicateKeyUpdate({ set: { roleCode: 'super_admin' } })
  }

  await seedOfficialHubAssets()

  return {
    roles: ROLES.length,
    permissions: USER_PERMISSIONS.length + MANAGER_PERMISSIONS.length,
    managerEmail,
    managerCreated,
  }
}
