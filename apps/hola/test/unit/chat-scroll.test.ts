/**
 * @name chat-scroll.test.ts
 * @description 自动化测试：会话滚动跟随判定
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  distanceFromBottom,
  isNearBottom,
  isProgrammaticScroll,
} from '@pages/sessions/lib/chat-scroll'

describe('会话滚动跟随判定', () => {
  it('距底部阈值内视为贴底跟随', () => {
    expect(distanceFromBottom({ scrollTop: 600, clientHeight: 400, scrollHeight: 1000 })).toBe(0)
    expect(isNearBottom({ scrollTop: 550, clientHeight: 400, scrollHeight: 1000 })).toBe(true)
    expect(isNearBottom({ scrollTop: 400, clientHeight: 400, scrollHeight: 1000 })).toBe(false)
  })

  it('自动贴底后内容继续长高到达的 scroll 事件不视为用户脱离底部', () => {
    expect(isProgrammaticScroll(600, 600)).toBe(true)
    expect(isProgrammaticScroll(601, 600)).toBe(true)
    expect(isProgrammaticScroll(500, 600)).toBe(false)
    expect(isProgrammaticScroll(600, null)).toBe(false)
  })
})
