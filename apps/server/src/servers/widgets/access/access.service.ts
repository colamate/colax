/**
 * @name access.service.ts
 * @description Fresh roles/permissions for a subject, used on every authenticated request.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { eq, inArray } from 'drizzle-orm'

import { db } from '../../common/database/client.js'
import {
  managerRoles,
  managers,
  rolePermissions,
  userRoles,
  users,
} from '../../common/database/schema.js'

export type SubjectKind = 'user' | 'manager'
export type SubjectStatus = 'active' | 'disabled' | 'missing'

export interface SubjectAccess {
  status: SubjectStatus
  roles: string[]
  permissions: string[]
}

/** Fresh roles/permissions for a subject, used on every authenticated request. */
export async function loadSubjectAccess(kind: SubjectKind, id: string): Promise<SubjectAccess> {
  if (kind === 'user') {
    const [user] = await db
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, id))
      .limit(1)

    if (!user) {
      return { status: 'missing', roles: [], permissions: [] }
    }

    const roleRows = await db
      .select({ code: userRoles.roleCode })
      .from(userRoles)
      .where(eq(userRoles.userId, id))

    return {
      status: user.status,
      roles: roleRows.map((row) => row.code),
      permissions: await permissionsForRoles(roleRows.map((row) => row.code)),
    }
  }

  const [manager] = await db
    .select({ status: managers.status })
    .from(managers)
    .where(eq(managers.id, id))
    .limit(1)

  if (!manager) {
    return { status: 'missing', roles: [], permissions: [] }
  }

  const roleRows = await db
    .select({ code: managerRoles.roleCode })
    .from(managerRoles)
    .where(eq(managerRoles.managerId, id))

  return {
    status: manager.status,
    roles: roleRows.map((row) => row.code),
    permissions: await permissionsForRoles(roleRows.map((row) => row.code)),
  }
}

export async function permissionsForRoles(roleCodes: string[]): Promise<string[]> {
  if (roleCodes.length === 0) {
    return []
  }

  const rows = await db
    .select({ code: rolePermissions.permissionCode })
    .from(rolePermissions)
    .where(inArray(rolePermissions.roleCode, roleCodes))

  return [...new Set(rows.map((row) => row.code))]
}
