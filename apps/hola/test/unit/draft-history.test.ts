/**
 * @name draft-history.test.ts
 * @description 自动化测试：userTextsOf
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { IDLE_CURSOR, stepNewer, stepOlder, userTextsOf } from '@/pages/sessions/lib/draft-history'

const MESSAGES = [
  { role: 'assistant', text: 'hi' },
  { role: 'user', text: '  ' },
  { role: 'user', text: 'first' },
  { role: 'user', text: 'first' },
  { role: 'user', text: 'second' },
  { role: 'tool', text: 'bash' },
] as const

describe('userTextsOf', () => {
  it('只取非空用户消息，去连续重复，最新在前', () => {
    expect(userTextsOf([...MESSAGES])).toEqual(['second', 'first'])
  })

  it('空列表返回空数组', () => {
    expect(userTextsOf([])).toEqual([])
  })
})

describe('stepOlder/stepNewer', () => {
  it('ArrowUp 逐步向更早移动，到头保持', () => {
    const texts = ['second', 'first']
    const first = stepOlder(texts, IDLE_CURSOR)
    const second = stepOlder(texts, first?.cursor ?? IDLE_CURSOR)
    expect(first?.text).toBe('second')
    expect(second?.text).toBe('first')
    expect(stepOlder(texts, second?.cursor ?? IDLE_CURSOR)).toBeNull()
  })

  it('ArrowDown 逐步回新，越过最新回到原文并退出', () => {
    const texts = ['second', 'first']
    const down = stepNewer(texts, { index: 1 }, '')
    expect(down).toEqual({ text: 'second', cursor: { index: 0 }, exited: false })
    expect(stepNewer(texts, { index: 0 }, 'orig')).toEqual({
      text: 'orig',
      cursor: IDLE_CURSOR,
      exited: true,
    })
  })
})
