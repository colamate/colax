/**
 * @name validation.test.ts
 * @description 邮箱、GitHub 地址、验证码与结构化经历校验的单测。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  isValidEmail,
  isValidGithubUrl,
  isValidPassword,
  isValidVerificationCode,
  normalizeEmail,
  normalizeGithubUrl,
  safeRedirectTarget,
  toProfileUpdate,
  validateEducation,
  validateProfileForm,
  validateWorkExperience,
} from '@widget/api/api'
import { errorMessage } from '@common/config/errors'

describe('邮箱与密码校验', () => {
  it('规范化邮箱并校验格式', () => {
    expect(normalizeEmail('  User@Example.COM ')).toBe('user@example.com')
    expect(isValidEmail('  User@Example.COM ')).toBe(true)
    expect(isValidEmail('not-an-email')).toBe(false)
    expect(isValidEmail(`${'a'.repeat(250)}@b.com`)).toBe(false)
  })

  it('密码长度需在 8–128 位', () => {
    expect(isValidPassword('short')).toBe(false)
    expect(isValidPassword('12345678')).toBe(true)
    expect(isValidPassword('x'.repeat(129))).toBe(false)
  })

  it('验证码必须为 6 位数字', () => {
    expect(isValidVerificationCode('123456')).toBe(true)
    expect(isValidVerificationCode(' 654321 ')).toBe(true)
    expect(isValidVerificationCode('12345')).toBe(false)
    expect(isValidVerificationCode('12a456')).toBe(false)
  })
})

describe('GitHub 地址校验', () => {
  it('只接受 https://github.com/<username>，允许空值与尾斜杠', () => {
    expect(isValidGithubUrl('')).toBe(true)
    expect(isValidGithubUrl('https://github.com/dbxiao')).toBe(true)
    expect(isValidGithubUrl('https://github.com/dbxiao/')).toBe(true)
    expect(normalizeGithubUrl('https://github.com/dbxiao/')).toBe('https://github.com/dbxiao')
    expect(isValidGithubUrl('http://github.com/dbxiao')).toBe(false)
    expect(isValidGithubUrl('https://github.com/dbxiao/repo')).toBe(false)
    expect(isValidGithubUrl('https://evil.com/dbxiao')).toBe(false)
  })
})

describe('结构化经历校验', () => {
  it('工作经历要求公司与职位非空并限制条数', () => {
    expect(validateWorkExperience([])).toEqual([])
    expect(
      validateWorkExperience([
        { company: 'Colax', role: 'Engineer', description: 'd'.repeat(1001) },
      ]),
    ).toEqual(['描述不能超过 1000 字'])
    expect(validateWorkExperience([{ company: '', role: 'Engineer' }])).toEqual([
      '请填写公司名称（≤120 字）',
    ])
    expect(
      validateWorkExperience(Array.from({ length: 31 }, () => ({ company: 'A', role: 'B' }))),
    ).toEqual(['工作经历最多 30 条'])
  })

  it('教育经历要求学校非空并校验学位/专业长度', () => {
    expect(validateEducation([{ school: 'THU', degree: 'BSc', major: 'CS' }])).toEqual([''])
    expect(validateEducation([{ school: '', degree: 'BSc' }])).toEqual([
      '请填写学校名称（≤120 字）',
    ])
    expect(validateEducation([{ school: 'THU', degree: 'd'.repeat(81) }])).toEqual([
      '学位不能超过 80 字',
    ])
  })

  it('个人资料表单整体校验并规范化请求体', () => {
    const values = {
      displayName: '  Alex ',
      githubUrl: ' https://github.com/alex/ ',
      country: ' 中国 ',
      bio: ' Hello ',
      workExperience: [{ company: ' A ', role: ' Dev ', startDate: '2022-01' }],
      education: [{ school: ' U ', degree: ' MS ' }],
    }
    expect(validateProfileForm(values)).toEqual({})
    expect(toProfileUpdate(values)).toEqual({
      displayName: 'Alex',
      githubUrl: 'https://github.com/alex',
      country: '中国',
      bio: 'Hello',
      workExperience: [
        { company: 'A', role: 'Dev', startDate: '2022-01', endDate: '', description: '' },
      ],
      education: [
        { school: 'U', degree: 'MS', major: '', startDate: '', endDate: '', description: '' },
      ],
    })
    expect(
      validateProfileForm({ ...values, displayName: '', githubUrl: 'javascript:alert(1)' }),
    ).toMatchObject({
      displayName: '用户名不能为空且不超过 64 字',
      githubUrl: '请输入 https://github.com/<用户名> 或留空',
    })
  })
})

describe('返回目标与错误文案', () => {
  it('拒绝外链与协议相对跳转', () => {
    expect(safeRedirectTarget('/profile')).toBe('/profile')
    expect(safeRedirectTarget('https://evil.com')).toBe('/profile')
    expect(safeRedirectTarget('//evil.com')).toBe('/profile')
    expect(safeRedirectTarget('/\\evil.com')).toBe('/profile')
    expect(safeRedirectTarget(null, '/')).toBe('/')
  })

  it('已知错误码映射为中文，未知码保留兜底', () => {
    expect(errorMessage('EMAIL_NOT_VERIFIED')).toContain('邮箱尚未验证')
    expect(errorMessage('LAST_LOGIN_METHOD')).toContain('至少需保留一种登录方式')
    expect(errorMessage('UNKNOWN_CODE', '自定义兜底')).toBe('自定义兜底')
  })
})
