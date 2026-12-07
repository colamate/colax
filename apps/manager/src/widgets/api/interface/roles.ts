/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** 角色与权限目录的 Request/Response 约束。 */

export interface RoleItem {
  code: string
  name: string
  description: string | null
  scope: 'user' | 'manager' | 'both'
  permissions: string[]
  userCount: number
  managerCount: number
  builtIn: boolean
}

export interface PermissionItem {
  code: string
  name: string
  description: string | null
}

export interface RoleDraft {
  code: string
  name: string
  description?: string
  scope: RoleItem['scope']
  permissionCodes: string[]
}
