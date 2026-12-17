/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { describe, expect, it } from 'vitest'

import { nextPlanMode } from '../../../../../src/servers/widgets/chat/chat.plan.js'

describe('计划模式命令解析', () => {
  it('无参数翻转开关，on/off 与中英文显式设置', () => {
    expect(nextPlanMode('', false)).toBe(true)
    expect(nextPlanMode('', true)).toBe(false)
    expect(nextPlanMode('on', false)).toBe(true)
    expect(nextPlanMode('进入', false)).toBe(true)
    expect(nextPlanMode('off', true)).toBe(false)
    expect(nextPlanMode('退出', true)).toBe(false)
    expect(nextPlanMode('exit', true)).toBe(false)
  })
})
