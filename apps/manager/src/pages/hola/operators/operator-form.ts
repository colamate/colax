/**
 * @name operator-form.ts
 * @description 运营商表单：默认值、校验与 DTO 转换。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { OperatorDraft, OperatorItem, OperatorPatch } from '@widget/api/interface/hola'

export interface OperatorFormValues {
  code: string
  name: string
  contactName: string
  contactEmail: string
  contactPhone: string
  description: string
  status: 'active' | 'disabled'
}

export const EMPTY_OPERATOR_FORM: OperatorFormValues = {
  code: '',
  name: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  description: '',
  status: 'active',
}

const OPERATOR_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]*$/
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** 编辑已有运营商时回填表单。 */
export function toOperatorForm(item: OperatorItem): OperatorFormValues {
  return {
    code: item.code,
    name: item.name,
    contactName: item.contactName ?? '',
    contactEmail: item.contactEmail ?? '',
    contactPhone: item.contactPhone ?? '',
    description: item.description ?? '',
    status: item.status,
  }
}

/** 校验运营商表单，返回错误文案；通过返回 null。 */
export function validateOperatorForm(form: OperatorFormValues): string | null {
  const code = form.code.trim()
  if (code.length < 2 || code.length > 64 || !OPERATOR_CODE_PATTERN.test(code)) {
    return '运营商编码需为 2-64 位小写字母、数字、短横线或下划线'
  }
  if (form.name.trim() === '') return '请输入运营商名称'
  const email = form.contactEmail.trim()
  if (email !== '' && !EMAIL_PATTERN.test(email)) return '请输入有效的联系邮箱'
  return null
}

/** 转换为新建请求体。 */
export function toOperatorDraft(form: OperatorFormValues): OperatorDraft {
  return {
    code: form.code.trim(),
    name: form.name.trim(),
    ...(form.contactName.trim() === '' ? {} : { contactName: form.contactName.trim() }),
    ...(form.contactEmail.trim() === '' ? {} : { contactEmail: form.contactEmail.trim() }),
    ...(form.contactPhone.trim() === '' ? {} : { contactPhone: form.contactPhone.trim() }),
    ...(form.description.trim() === '' ? {} : { description: form.description.trim() }),
    status: form.status,
  }
}

/** 转换为编辑请求体；空联系人字段显式提交 null 以清空旧值。 */
export function toOperatorPatch(form: OperatorFormValues): OperatorPatch {
  return {
    code: form.code.trim(),
    name: form.name.trim(),
    contactName: form.contactName.trim() === '' ? null : form.contactName.trim(),
    contactEmail: form.contactEmail.trim() === '' ? null : form.contactEmail.trim(),
    contactPhone: form.contactPhone.trim() === '' ? null : form.contactPhone.trim(),
    description: form.description.trim() === '' ? null : form.description.trim(),
    status: form.status,
  }
}
