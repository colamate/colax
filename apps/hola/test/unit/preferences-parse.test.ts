/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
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
  })
})
