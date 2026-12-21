/**
 * @name roles.ts
 * @description 角色与权限目录的 Request/Response 约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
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
