/**
 * @name preferences.test.ts
 * @description 自动化测试：parsePreferences
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  DEFAULT_PREFERENCES,
  parsePreferences,
  parseSessionView,
  readSidebarCollapsed,
  resolveDark,
  writeSidebarCollapsed,
} from '@common/config/preferences'

describe('parsePreferences', () => {
  it('falls back to defaults for missing or malformed values', () => {
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES)
    expect(parsePreferences('not-json')).toEqual(DEFAULT_PREFERENCES)
    expect(parsePreferences('{"themeMode":"blue","density":"huge"}')).toEqual(DEFAULT_PREFERENCES)
  })

  it('keeps valid fields and repairs only the invalid ones', () => {
    const parsed = parsePreferences(
      '{"themeMode":"dark","density":"compact","primaryColor":"#fff"}',
    )
    expect(parsed.themeMode).toBe('dark')
    expect(parsed.density).toBe('compact')
    expect(parsed.primaryColor).toBe(DEFAULT_PREFERENCES.primaryColor)
  })
})

describe('resolveDark', () => {
  it('follows the OS in system mode and pins explicit modes', () => {
    expect(resolveDark('system', true)).toBe(true)
    expect(resolveDark('system', false)).toBe(false)
    expect(resolveDark('dark', false)).toBe(true)
    expect(resolveDark('light', true)).toBe(false)
  })
})

describe('parseSessionView', () => {
  it('defaults to project grouping and accepts flat', () => {
    expect(parseSessionView(null)).toBe('project')
    expect(parseSessionView('unknown')).toBe('project')
    expect(parseSessionView('flat')).toBe('flat')
  })
})

describe('sidebar collapsed preference', () => {
  it('defaults to expanded and round-trips through storage', () => {
    const store = new Map<string, string>()
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
    }
    expect(readSidebarCollapsed(storage)).toBe(false)
    writeSidebarCollapsed(true, storage)
    expect(readSidebarCollapsed(storage)).toBe(true)
    writeSidebarCollapsed(false, storage)
    expect(readSidebarCollapsed(storage)).toBe(false)
  })
})
