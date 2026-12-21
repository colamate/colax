/**
 * @name sidebar-shortcuts.test.ts
 * @description 自动化测试：侧边栏快捷键匹配
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { matchSidebarShortcut, sidebarShortcutHint } from '@/pages/sessions/lib/sidebar-shortcuts'

function event(
  key: string,
  modifiers: Partial<{
    metaKey: boolean
    ctrlKey: boolean
    altKey: boolean
    shiftKey: boolean
    isComposing: boolean
  }> = {},
) {
  return {
    key,
    metaKey: true,
    ctrlKey: false,
    altKey: true,
    shiftKey: false,
    ...modifiers,
  }
}

describe('侧边栏快捷键匹配', () => {
  it('Meta+Alt 命中新会话/收起侧栏/搜索/添加工作区', () => {
    expect(matchSidebarShortcut(event('n'))).toBe('new-session')
    expect(matchSidebarShortcut(event('B'))).toBe('toggle-sidebar')
    expect(matchSidebarShortcut(event('k'))).toBe('search')
    expect(matchSidebarShortcut(event('o'))).toBe('add-workspace')
  })

  it('Ctrl+Alt 兼容非 macOS 键位', () => {
    expect(matchSidebarShortcut(event('n', { metaKey: false, ctrlKey: true }))).toBe('new-session')
  })

  it('缺少 Meta/Ctrl 或 Alt、带 Shift、输入法组合态均不触发', () => {
    expect(matchSidebarShortcut(event('n', { metaKey: false }))).toBeNull()
    expect(matchSidebarShortcut(event('n', { altKey: false }))).toBeNull()
    expect(matchSidebarShortcut(event('n', { shiftKey: true }))).toBeNull()
    expect(matchSidebarShortcut(event('n', { isComposing: true }))).toBeNull()
    expect(matchSidebarShortcut(event('x'))).toBeNull()
  })

  it('提示文案与上游默认键位一致', () => {
    expect(sidebarShortcutHint('new-session')).toBe('⌥⌘N')
    expect(sidebarShortcutHint('toggle-sidebar')).toBe('⌥⌘B')
    expect(sidebarShortcutHint('search')).toBe('⌥⌘K')
    expect(sidebarShortcutHint('add-workspace')).toBe('⌥⌘O')
  })
})
