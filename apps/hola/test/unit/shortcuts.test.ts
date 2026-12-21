/**
 * @name shortcuts.test.ts
 * @description 自动化测试：快捷键体系
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  captureShortcut,
  findShortcutConflict,
  formatShortcut,
  matchShortcutAction,
  readShortcutOverrides,
  resetShortcutOverride,
  resolveShortcutBindings,
  writeShortcutOverrides,
} from '@/pages/sessions/lib/shortcuts'

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value)
    },
  }
}

describe('快捷键体系', () => {
  it('默认键位匹配 ⌥⌘N/B/K/O 与 ⌘/', () => {
    const bindings = resolveShortcutBindings({})
    expect(formatShortcut(bindings.search)).toBe('⌥⌘K')
    expect(formatShortcut(bindings['shortcuts-reference'])).toBe('⌘/')
    expect(
      matchShortcutAction(
        { key: 'k', metaKey: true, ctrlKey: false, altKey: true, shiftKey: false },
        bindings,
      ),
    ).toBe('search')
    expect(
      matchShortcutAction(
        { key: '/', metaKey: false, ctrlKey: true, altKey: false, shiftKey: false },
        bindings,
      ),
    ).toBe('shortcuts-reference')
    expect(
      matchShortcutAction(
        { key: 'a', metaKey: true, ctrlKey: false, altKey: false, shiftKey: false },
        bindings,
      ),
    ).toBeNull()
  })

  it('录制新键位要求修饰键并检测冲突，覆盖可持久化与恢复默认', () => {
    const storage = memoryStorage()
    expect(
      captureShortcut({ key: 'j', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false }),
    ).toBeNull()
    const captured = captureShortcut({
      key: 'J',
      metaKey: true,
      ctrlKey: false,
      altKey: true,
      shiftKey: false,
    })
    expect(captured).toEqual({ key: 'j', mod: true, alt: true, shift: false })
    const bindings = resolveShortcutBindings({})
    expect(findShortcutConflict(captured!, 'search', bindings)).toBeNull()
    expect(
      findShortcutConflict({ key: 'n', mod: true, alt: true, shift: false }, 'search', bindings),
    ).toBe('new-session')
    writeShortcutOverrides({ search: captured! }, storage)
    expect(readShortcutOverrides(storage)).toEqual({ search: captured })
    expect(resetShortcutOverride({ search: captured! }, 'search')).toEqual({})
  })
})
