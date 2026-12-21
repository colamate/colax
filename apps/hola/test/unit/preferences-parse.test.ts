/**
 * @name preferences-parse.test.ts
 * @description 自动化测试：偏好解析
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { DEFAULT_PREFERENCES, parsePreferences } from '@/common/config/preferences'

describe('偏好解析', () => {
  it('空输入返回默认偏好', () => {
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES)
    expect(parsePreferences('')).toEqual(DEFAULT_PREFERENCES)
  })

  it('默认强调色对齐 Harness 蓝', () => {
    expect(DEFAULT_PREFERENCES.primaryColor).toBe('#4176e6')
    expect(DEFAULT_PREFERENCES.fontSize).toBe('standard')
    expect(DEFAULT_PREFERENCES.radius).toBe('standard')
  })

  it('历史默认色迁移到当前默认', () => {
    const parsed = parsePreferences(JSON.stringify({ primaryColor: '#1677FF' }))
    expect(parsed.primaryColor).toBe('#4176e6')
  })

  it('用户自定义色保持不变', () => {
    const parsed = parsePreferences(JSON.stringify({ primaryColor: '#e5484d' }))
    expect(parsed.primaryColor).toBe('#e5484d')
  })

  it('非法色值回退默认', () => {
    expect(parsePreferences(JSON.stringify({ primaryColor: 'red' })).primaryColor).toBe('#4176e6')
  })

  it('未知主题与密度回退默认', () => {
    const parsed = parsePreferences(JSON.stringify({ themeMode: 'x', density: 'y' }))
    expect(parsed.themeMode).toBe(DEFAULT_PREFERENCES.themeMode)
    expect(parsed.density).toBe(DEFAULT_PREFERENCES.density)
    expect(parsed.fontSize).toBe(DEFAULT_PREFERENCES.fontSize)
    expect(parsed.radius).toBe(DEFAULT_PREFERENCES.radius)
  })

  it('字号与圆角档位可读写，未知值逐字段回退', () => {
    const parsed = parsePreferences(
      JSON.stringify({ fontSize: 'large', radius: 'small', density: 'compact' }),
    )
    expect(parsed.fontSize).toBe('large')
    expect(parsed.radius).toBe('small')
    expect(parsed.density).toBe('compact')

    const repaired = parsePreferences(JSON.stringify({ fontSize: 'x', radius: 'huge' }))
    expect(repaired.fontSize).toBe('standard')
    expect(repaired.radius).toBe('standard')
  })
})
