/**
 * @name session-list.test.ts
 * @description 自动化测试：分组水位线
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { hasMoreSessions, visibleSessions } from '@/pages/sessions/lib/session-list'

const ITEMS = [
  { id: 's1' },
  { id: 's2' },
  { id: 's3' },
  { id: 's4' },
  { id: 's5' },
  { id: 's6' },
  { id: 's7' },
]

describe('分组水位线', () => {
  it('默认展示前 5 个', () => {
    expect(visibleSessions(ITEMS, false, null).map((item) => item.id)).toEqual([
      's1',
      's2',
      's3',
      's4',
      's5',
    ])
    expect(hasMoreSessions(ITEMS, false, null)).toBe(true)
  })

  it('不足 5 个时全部展示且无更多按钮', () => {
    const few = ITEMS.slice(0, 3)
    expect(visibleSessions(few, false, null)).toHaveLength(3)
    expect(hasMoreSessions(few, false, null)).toBe(false)
  })

  it('展开后展示全部', () => {
    expect(visibleSessions(ITEMS, true, null)).toHaveLength(7)
    expect(hasMoreSessions(ITEMS, true, null)).toBe(false)
  })

  it('选中项超出水位线时自动扩展到该项', () => {
    expect(visibleSessions(ITEMS, false, 's7').map((item) => item.id)).toEqual([
      's1',
      's2',
      's3',
      's4',
      's5',
      's6',
      's7',
    ])
    expect(hasMoreSessions(ITEMS, false, 's7')).toBe(false)
  })

  it('选中项在水位线内时不扩展', () => {
    expect(visibleSessions(ITEMS, false, 's3')).toHaveLength(5)
    expect(hasMoreSessions(ITEMS, false, 's3')).toBe(true)
  })

  it('选中项不在分组内时不扩展', () => {
    expect(visibleSessions(ITEMS, false, 'other')).toHaveLength(5)
  })
})
