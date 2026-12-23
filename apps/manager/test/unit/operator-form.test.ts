/**
 * @name operator-form.test.ts
 * @description 自动化测试：运营商表单校验与 DTO 转换
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  EMPTY_OPERATOR_FORM,
  toOperatorDraft,
  toOperatorForm,
  toOperatorPatch,
  validateOperatorForm,
} from '@pages/hola/operators/operator-form'

describe('运营商表单', () => {
  it('校验编码、名称与邮箱', () => {
    expect(validateOperatorForm(EMPTY_OPERATOR_FORM)).toContain('运营商编码')
    expect(validateOperatorForm({ ...EMPTY_OPERATOR_FORM, code: 'East', name: '华东' })).toContain(
      '小写字母',
    )
    expect(validateOperatorForm({ ...EMPTY_OPERATOR_FORM, code: 'east', name: '' })).toBe(
      '请输入运营商名称',
    )
    expect(
      validateOperatorForm({
        ...EMPTY_OPERATOR_FORM,
        code: 'east',
        name: '华东',
        contactEmail: 'bad-email',
      }),
    ).toBe('请输入有效的联系邮箱')
    expect(
      validateOperatorForm({
        ...EMPTY_OPERATOR_FORM,
        code: 'east_china',
        name: '华东运营商',
        contactEmail: 'ops@example.com',
      }),
    ).toBeNull()
  })

  it('新建时忽略空联系人字段，编辑时用 null 清空旧值', () => {
    const form = {
      ...EMPTY_OPERATOR_FORM,
      code: ' east ',
      name: ' 华东 ',
      contactEmail: 'ops@example.com',
    }
    expect(toOperatorDraft(form)).toEqual({
      code: 'east',
      name: '华东',
      contactEmail: 'ops@example.com',
      status: 'active',
    })
    expect(toOperatorPatch({ ...EMPTY_OPERATOR_FORM, code: 'east', name: '华东' })).toEqual({
      code: 'east',
      name: '华东',
      contactName: null,
      contactEmail: null,
      contactPhone: null,
      description: null,
      status: 'active',
    })
  })

  it('编辑回填已有运营商字段', () => {
    expect(
      toOperatorForm({
        id: 'op-1',
        code: 'east',
        name: '华东',
        contactName: null,
        contactEmail: 'ops@example.com',
        contactPhone: null,
        description: null,
        status: 'disabled',
        userCount: 2,
        createdAt: '2026-12-22T00:00:00.000Z',
        updatedAt: '2026-12-22T00:00:00.000Z',
      }),
    ).toEqual({
      code: 'east',
      name: '华东',
      contactName: '',
      contactEmail: 'ops@example.com',
      contactPhone: '',
      description: '',
      status: 'disabled',
    })
  })
})
