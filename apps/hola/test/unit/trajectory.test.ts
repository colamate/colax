/**
 * @name trajectory.test.ts
 * @description 自动化测试：buildTrajectory
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import type { SessionEvent } from '../../src/widgets/api/interface/sessions'
import {
  buildTrajectory,
  filterTrajectory,
  formatTrajectoryDuration,
  trajectoryRecordMatches,
} from '../../src/pages/sessions/lib/trajectory'
import {
  deriveTrajectoryTimeline,
  findTrajectoryRecord,
  timelinePercent,
} from '../../src/pages/sessions/lib/trajectory-timeline'

const BASE = Date.parse('2026-12-10T10:00:00.000Z')

function event(
  seq: number,
  type: string,
  payload: Record<string, unknown>,
  offsetMs: number,
): SessionEvent {
  return {
    id: seq + 1,
    sessionId: 'session-1',
    seq,
    type,
    payload,
    createdAt: new Date(BASE + offsetMs).toISOString(),
  }
}

function conversation(): SessionEvent[] {
  return [
    event(0, 'chat/user', { text: '  北京  天气预报 ' }, 0),
    event(1, 'chat/reasoning', { text: '需要检索实时天气。' }, 40),
    event(2, 'chat/assistant', { text: '我先搜索一下。' }, 120),
    event(
      3,
      'chat/tool-call',
      { callId: 'c1', name: 'web_search', arguments: '{"q":"北京"}' },
      160,
    ),
    event(4, 'chat/tool-result', { callId: 'c1', output: '晴，0℃', isError: false }, 1_360),
    event(5, 'chat/assistant', { text: '今天晴。' }, 1_500),
    event(6, 'chat/user', { text: '明天呢？' }, 2_000),
    event(
      7,
      'chat/tool-call',
      { callId: 'c2', name: 'web_fetch', arguments: '{"url":"x"}' },
      2_100,
    ),
    event(8, 'chat/tool-result', { callId: 'c2', output: '请求失败', isError: true }, 2_460),
  ]
}

describe('buildTrajectory', () => {
  it('按用户消息分轮，并把工具结果并入调用行', () => {
    const model = buildTrajectory(conversation())

    expect(model.records).toHaveLength(7)
    expect(model.turns).toHaveLength(2)
    expect(model.stats).toMatchObject({ turns: 2, tools: 2, errors: 1 })

    const tool = model.records.find((record) => record.tool?.callId === 'c1')
    expect(tool?.tool).toMatchObject({ status: 'done', output: '晴，0℃' })
    expect(tool?.durationMs).toBe(1_200)
  })

  it('reasoning 与同一模型的正文共享步骤，下一次正文才进入下一步', () => {
    const model = buildTrajectory(conversation())
    const [first, second] = model.turns

    expect(first?.records.map((record) => record.step)).toEqual([0, 1, 1, 1, 2])
    expect(second?.records[0]?.step).toBe(0)
    expect(model.stats.steps).toBe(3)
  })

  it('失败结果标记为 error 并保留耗时', () => {
    const model = buildTrajectory(conversation())
    const failed = model.records.find((record) => record.tool?.callId === 'c2')

    expect(failed?.isError).toBe(true)
    expect(failed?.tool).toMatchObject({ status: 'error', isError: true })
    expect(failed?.durationMs).toBe(360)
  })

  it('未配对的结果与未知事件被忽略', () => {
    const model = buildTrajectory([
      event(0, 'chat/user', { text: '你好' }, 0),
      event(1, 'chat/tool-result', { callId: 'missing', output: 'x' }, 10),
      event(2, 'session/config', { anything: true }, 20),
    ])

    expect(model.records).toHaveLength(1)
    expect(model.stats.tools).toBe(0)
  })

  it('空事件返回空模型', () => {
    expect(buildTrajectory([]).turns).toHaveLength(0)
    expect(buildTrajectory([]).stats.spanMs).toBeNull()
  })

  it('用时按轮累计，排除轮次之间的空闲', () => {
    const model = buildTrajectory(conversation())
    expect(model.stats.spanMs).toBe(1_960)
  })
})

describe('search', () => {
  it('能匹配工具参数与结果', () => {
    const model = buildTrajectory(conversation())
    const tool = model.records.find((record) => record.tool?.callId === 'c1')

    expect(tool !== undefined && trajectoryRecordMatches(tool, 'web_search')).toBe(true)
    expect(tool !== undefined && trajectoryRecordMatches(tool, '0℃')).toBe(true)
    expect(tool !== undefined && trajectoryRecordMatches(tool, '不存在')).toBe(false)
  })

  it('过滤后只保留命中的轮次', () => {
    const model = buildTrajectory(conversation())
    const turns = filterTrajectory(model, '明天')

    expect(turns).toHaveLength(1)
    expect(turns[0]?.records).toHaveLength(1)
    expect(filterTrajectory(model, '')).toHaveLength(2)
  })
})

describe('timeline', () => {
  it('顺序模式每条记录等宽', () => {
    const model = buildTrajectory(conversation())
    const timeline = deriveTrajectoryTimeline(model, 'sequence')

    expect(timeline?.spans).toHaveLength(model.records.length)
    expect(timeline?.domain).toBe(model.records.length)
    expect(timeline?.spans[0]).toMatchObject({ start: 0, end: 1, lane: 0 })
  })

  it('耗时模式按记录耗时压缩空闲', () => {
    const model = buildTrajectory(conversation())
    const timeline = deriveTrajectoryTimeline(model, 'duration')

    expect(timeline?.domain).toBe(5 + 1_200 + 360)
    const tool = timeline?.spans.find((span) => span.id === 'tool-c1')
    expect(tool).toMatchObject({ start: 3, end: 1_203, lane: 2 })
  })

  it('百分比换算不会越界', () => {
    expect(timelinePercent(0, 1, 4)).toEqual({ left: '0%', width: '25%' })
    const edge = timelinePercent(3, 4, 4)
    expect(edge.left).toBe('75%')
    expect(edge.width).toBe('25%')
  })

  it('按 id 查找记录', () => {
    const model = buildTrajectory(conversation())
    expect(findTrajectoryRecord(model, 'tool-c1')?.tool?.callId).toBe('c1')
    expect(findTrajectoryRecord(model, 'missing')).toBeNull()
    expect(findTrajectoryRecord(model, null)).toBeNull()
  })
})

describe('formatTrajectoryDuration', () => {
  it('毫秒与秒的展示', () => {
    expect(formatTrajectoryDuration(null)).toBe('—')
    expect(formatTrajectoryDuration(0)).toBe('0 毫秒')
    expect(formatTrajectoryDuration(360)).toBe('360 毫秒')
    expect(formatTrajectoryDuration(1_200)).toBe('1.2 秒')
    expect(formatTrajectoryDuration(12_500)).toBe('12.5 秒')
  })
})
