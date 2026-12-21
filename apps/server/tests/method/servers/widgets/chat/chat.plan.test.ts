/**
 * @name chat.plan.test.ts
 * @description 自动化测试：计划模式命令解析
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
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
