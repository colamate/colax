/**
 * @name role-form.ts
 * @description 新建角色的空表单。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { RoleDraft } from '@widget/api/interface/roles'
import type { RoleFormValues } from '@pages/permissions/interface/types'

/** 新建角色的空表单。 */
export const EMPTY_ROLE: RoleFormValues = {
  code: '',
  name: '',
  description: '',
  scope: 'both',
  permissionCodes: [],
}

/** 角色表单字段级错误。 */
export interface RoleFieldErrors {
  code?: string
  name?: string
}

/** 返回角色表单逐字段错误。 */
export function validateRoleFields(form: RoleFormValues): RoleFieldErrors {
  const errors: RoleFieldErrors = {}
  if (!/^[a-z][a-z0-9_]*$/.test(form.code)) {
    errors.code = '标识必须以小写字母开头，只包含小写字母、数字和下划线'
  }
  if (form.name.trim() === '') errors.name = '请输入名称'
  return errors
}

/**
 * 校验角色表单。
 *
 * @param form 当前表单值
 * @returns 首条错误文案；通过返回 null
 */
export function validateRoleForm(form: RoleFormValues): string | null {
  const errors = validateRoleFields(form)
  return errors.code ?? errors.name ?? null
}

/**
 * 把表单转换为提交用 Draft。
 *
 * @param form 已通过校验的表单值
 * @returns 去掉首尾空白的角色 Draft
 */
export function toRoleDraft(form: RoleFormValues): RoleDraft {
  return {
    code: form.code,
    name: form.name.trim(),
    description: form.description.trim(),
    scope: form.scope,
    permissionCodes: form.permissionCodes,
  }
}
