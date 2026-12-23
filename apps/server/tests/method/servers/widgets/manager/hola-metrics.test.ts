/**
 * @name hola-metrics.test.ts
 * @description 自动化测试：Hola 看板时间桶计算
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import { buildBuckets } from '@widget/manager/hola-metrics.service.js'

describe('Hola 看板时间桶', () => {
  const now = new Date(2026, 11, 22, 15, 30, 0)

  it('当日只生成一个今日桶', () => {
    const buckets = buildBuckets('today', now)
    const bucket = buckets[0]
    expect(buckets).toHaveLength(1)
    expect(bucket?.label).toBe('今日 2026-12-22')
    expect((bucket?.end.getTime() ?? 0) - (bucket?.start.getTime() ?? 0)).toBe(24 * 60 * 60 * 1000)
  })

  it('按日、按周、按月分别生成近 7 天、8 周、6 个月连续桶', () => {
    const days = buildBuckets('day', now)
    expect(days).toHaveLength(7)
    expect(days[0]?.key).toBe('2026-12-16')
    expect(days[6]?.key).toBe('2026-12-22')

    const weeks = buildBuckets('week', now)
    expect(weeks).toHaveLength(8)
    expect(weeks[7]?.label).toBe('2026-12-21 ~ 2026-12-27')

    const months = buildBuckets('month', now)
    expect(months).toHaveLength(6)
    expect(months[0]?.key).toBe('2026-07')
    expect(months[5]?.key).toBe('2026-12')
  })
})
