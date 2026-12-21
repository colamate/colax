/**
 * @name stream-line.test.ts
 * @description 自动化测试：streamLine
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { streamLine } from '../src/index.js'

describe('streamLine', () => {
  it('输出带标记的单行 JSON，保留增量文本', () => {
    const line = streamLine('__MARK__', {
      sessionId: 's1',
      frame: { type: 'chunk', chunk: { type: 'reasoning-delta', text: '想' } },
    })
    expect(line.startsWith('__MARK__')).toBe(true)
    expect(line.endsWith('\n')).toBe(true)
    expect(JSON.parse(line.slice('__MARK__'.length))).toEqual({
      sessionId: 's1',
      frame: { type: 'chunk', chunk: { type: 'reasoning-delta', text: '想' } },
    })
  })
})
