/**
 * @name manager-form.ts
 * @description 新建管理员的空表单。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ManagerDraft } from '@widget/api/interface/managers'
import type { ManagerFormValues } from '@pages/permissions/interface/types'

/** 新建管理员的空表单。 */
export const EMPTY_MANAGER: ManagerFormValues = {
  email: '',
  displayName: '',
  password: '',
  roleCodes: [],
}

/** 管理员表单字段级错误。 */
export interface ManagerFieldErrors {
  email?: string
  displayName?: string
  password?: string
}

/** 返回管理员表单逐字段错误。 */
export function validateManagerFields(form: ManagerFormValues): ManagerFieldErrors {
  const errors: ManagerFieldErrors = {}
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = '请输入有效邮箱'
  if (form.displayName.trim() === '') errors.displayName = '请输入名称'
  if (form.password.length < 8) errors.password = '初始密码至少 8 位'
  return errors
}

/**
 * 校验管理员表单。
 *
 * @param form 当前表单值
 * @returns 首条错误文案；通过返回 null
 */
export function validateManagerForm(form: ManagerFormValues): string | null {
  const errors = validateManagerFields(form)
  return errors.email ?? errors.displayName ?? errors.password ?? null
}

/**
 * 把表单转换为创建管理员的 Draft。
 *
 * @param form 已通过校验的表单值
 * @returns 去空白的管理员 Draft
 */
export function toManagerDraft(form: ManagerFormValues): ManagerDraft {
  return {
    email: form.email.trim(),
    displayName: form.displayName.trim(),
    password: form.password,
    roleCodes: form.roleCodes,
  }
}
