/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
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
