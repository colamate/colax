/**
 * @name automations.time.test.ts
 * @description 自动化测试：自动化任务下次运行时间
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { nextRunAt } from '../../../../../src/servers/widgets/openbot/automations/automations.time.js'

describe('自动化任务下次运行时间', () => {
  it('按分钟间隔推进，非法间隔回退 1 分钟', () => {
    const from = new Date('2026-12-18T00:00:00.000Z')
    expect(nextRunAt(from, 30).toISOString()).toBe('2026-12-18T00:30:00.000Z')
    expect(nextRunAt(from, 0).toISOString()).toBe('2026-12-18T00:01:00.000Z')
  })
})
