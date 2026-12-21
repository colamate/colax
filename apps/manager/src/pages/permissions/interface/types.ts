/**
 * @name types.ts
 * @description 权限页私有类型：角色与管理员表单值约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { RoleItem } from '../../../widgets/api/interface/roles'

/** 权限页私有类型：角色与管理员表单值约束。 */

export interface RoleFormValues {
  code: string
  name: string
  description: string
  scope: RoleItem['scope']
  permissionCodes: string[]
}

export interface ManagerFormValues {
  email: string
  displayName: string
  password: string
  roleCodes: string[]
}
