/**
 * @name interaction-ux.test.ts
 * @description 自动化测试：阶段 3 移动端折叠筛选、交互安全反馈、字段级校验、空态/重试与加载体验
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { validateManagerFields } from '@pages/permissions/lib/manager-form'
import { validateRoleFields } from '@pages/permissions/lib/role-form'
import { EMPTY_OPERATOR_FORM, validateOperatorFields } from '@pages/hola/operators/operator-form'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '../..')
const SRC = join(ROOT, 'src')

function read(relative: string): string {
  return readFileSync(join(SRC, relative), 'utf8')
}

const LIST_PAGES = [
  'pages/users/users.tsx',
  'pages/audit/audit.tsx',
  'pages/hola/sessions/SessionLogs.tsx',
  'pages/hola/operators/OperatorsPanel.tsx',
  'pages/permissions/components/ManagersPanel.tsx',
  'pages/permissions/components/RolesPanel.tsx',
]

describe('Alpha Admin 交互反馈与移动端信息密度（阶段 3）', () => {
  it('列表页移动端折叠筛选并显示已启用数量', () => {
    const frame = read('widgets/module/page-frame/pageFrame.tsx')
    expect(frame).toContain('toolbar-filter-toggle')
    expect(frame).toContain('activeFilterCount')
    expect(frame).toContain('aria-expanded={filtersOpen}')
    for (const file of LIST_PAGES) {
      const source = read(file)
      expect(source, file).toContain('collapsible')
      expect(source, file).toContain('activeFilterCount={activeFilterCount}')
    }
  })

  it('高风险状态切换统一确认并带行级 pending 状态', () => {
    for (const file of [
      'pages/users/users.tsx',
      'pages/permissions/components/ManagersPanel.tsx',
      'pages/hola/operators/OperatorsPanel.tsx',
    ]) {
      const source = read(file)
      expect(source, file).toContain('Popconfirm')
      expect(source, file).toContain('pendingId')
      expect(source, file).toContain('loading={pendingId ===')
      expect(source, file).toContain('finally')
    }
  })

  it('表单校验提供字段级错误，同时保持首条错误兼容接口', () => {
    expect(validateOperatorFields(EMPTY_OPERATOR_FORM)).toEqual({
      code: '运营商编码需为 2-64 位小写字母、数字、短横线或下划线',
      name: '请输入运营商名称',
    })
    expect(
      validateOperatorFields({
        ...EMPTY_OPERATOR_FORM,
        code: 'east',
        name: '华东',
        contactEmail: 'bad',
      }),
    ).toEqual({ contactEmail: '请输入有效的联系邮箱' })
    expect(
      validateRoleFields({
        code: 'Bad',
        name: '',
        description: '',
        scope: 'both',
        permissionCodes: [],
      }),
    ).toEqual({
      code: '标识必须以小写字母开头，只包含小写字母、数字和下划线',
      name: '请输入名称',
    })
    expect(
      validateManagerFields({ email: 'bad', displayName: '', password: '123', roleCodes: [] }),
    ).toEqual({ email: '请输入有效邮箱', displayName: '请输入名称', password: '初始密码至少 8 位' })
    for (const file of [
      'pages/hola/operators/OperatorsPanel.tsx',
      'pages/permissions/components/RoleFormDialog.tsx',
      'pages/permissions/components/ManagerCreateDialog.tsx',
    ]) {
      const source = read(file)
      expect(source, file).toContain('validateStatus=')
      expect(source, file).toContain('help=')
    }
  })

  it('列表空态提供下一步操作，错误提示提供重试，资料页使用骨架屏', () => {
    for (const file of LIST_PAGES) {
      const source = read(file)
      expect(source, file).toContain('TableEmpty')
      expect(source, file).toContain('RetryAlert')
      expect(source, file).toContain('清空筛选')
    }
    const frame = read('widgets/module/page-frame/pageFrame.tsx')
    expect(frame).toContain('TableEmpty')
    expect(frame).toContain('RetryAlert')
    expect(frame).toContain('重试')
    const profile = read('pages/profile/profile.tsx')
    expect(profile).toContain('Skeleton')
    expect(read('widgets/module/page-frame/pageFrame.module.css')).toContain(
      'font-variant-numeric: tabular-nums',
    )
  })
})
