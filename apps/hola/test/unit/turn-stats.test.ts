/**
 * @name turn-stats.test.ts
 * @description 自动化测试：对话用量统计
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  conversationUsage,
  formatOutputSpeed,
  formatTokenCount,
  turnUsage,
} from '@pages/sessions/lib/turn-stats'
import type { AssistantTurn, ConversationItem } from '@widget/lib/chat-turns'

function turn(overrides: Partial<AssistantTurn> = {}): AssistantTurn {
  return {
    key: 'turn-1',
    user: {
      id: 1,
      role: 'user',
      text: '你好',
      createdAt: '2026-12-16T03:00:00.000Z',
    },
    parts: [
      {
        kind: 'reply',
        message: {
          id: 2,
          role: 'assistant',
          text: '你好',
          createdAt: '2026-12-16T03:00:03.000Z',
          usage: {
            inputTokens: 1000,
            outputTokens: 200,
            totalTokens: 1200,
            cacheReadTokens: 400,
          },
        },
      },
    ],
    stopped: null,
    error: null,
    startedAt: '2026-12-16T03:00:00.000Z',
    endedAt: '2026-12-16T03:00:04.000Z',
    durationMs: 4000,
    completed: true,
    toolCount: 0,
    stepCount: 1,
    lastReplyId: 2,
    ...overrides,
  }
}

describe('对话用量统计', () => {
  it('汇总多段回复的 token、缓存与输出速度', () => {
    const stats = turnUsage(turn())
    expect(stats).toMatchObject({
      calls: 1,
      inputTokens: 1000,
      outputTokens: 200,
      totalTokens: 1200,
      cacheReadTokens: 400,
      durationMs: 4000,
    })
    expect(stats.outputSpeed).toBeCloseTo(50)
    // DSH 的 inputTokens 不含缓存读取，命中率分母需加上缓存读取与写入。
    expect(stats.cacheRate).toBeCloseTo(400 / (1000 + 400))
  })

  it('缓存读取大于未缓存输入时命中率仍不超过 100%', () => {
    const stats = turnUsage(
      turn({
        parts: [
          {
            kind: 'reply',
            message: {
              id: 2,
              role: 'assistant',
              text: '你好',
              createdAt: '2026-12-16T03:00:03.000Z',
              usage: {
                inputTokens: 1534,
                outputTokens: 393,
                totalTokens: 47838,
                cacheReadTokens: 45911,
              },
            },
          },
        ],
      }),
    )
    expect(stats.cacheRate).toBeCloseTo(45911 / (1534 + 45911))
    expect(Math.round((stats.cacheRate ?? 0) * 100)).toBe(97)
  })

  it('扣除工具耗时后计算速度，无用量时不伪造速度', () => {
    const withTool = turn({
      parts: [
        {
          kind: 'group',
          group: {
            key: 'group-1',
            rows: [
              {
                key: 'row-1',
                kind: 'tool',
                message: {
                  id: 3,
                  role: 'tool',
                  text: 'bash',
                  createdAt: '2026-12-16T03:00:00.000Z',
                  tool: {
                    callId: 'c1',
                    name: 'bash',
                    arguments: '{}',
                    status: 'done',
                    finishedAt: '2026-12-16T03:00:02.000Z',
                  },
                },
              },
            ],
            title: '执行了命令',
            running: false,
            category: {
              key: 'commands',
              label: '运行命令',
              running: '正在运行命令',
              done: '执行了命令',
            },
            toolCount: 1,
          },
        },
        turn().parts[0]!,
      ],
    })
    const stats = turnUsage(withTool)
    expect(stats.toolMs).toBe(2000)
    expect(stats.outputSpeed).toBeCloseTo(100)
    const empty = turnUsage(turn({ parts: [], completed: true }))
    expect(empty.outputSpeed).toBeNull()
    expect(empty.totalTokens).toBe(0)
  })

  it('会话级统计累加各轮并格式化展示', () => {
    const conversation: ConversationItem[] = [
      { kind: 'turn', turn: turn() },
      { kind: 'turn', turn: turn({ key: 'turn-2' }) },
    ]
    const stats = conversationUsage(conversation)
    expect(stats.calls).toBe(2)
    expect(stats.totalTokens).toBe(2400)
    expect(stats.outputSpeed).toBeCloseTo(50)
    expect(formatTokenCount(2400)).toBe('2.4k')

    // 没有用量的历史轮次不得拉低会话级输出速度，口径应与单轮页脚一致。
    const withOldTurn: ConversationItem[] = [
      { kind: 'turn', turn: turn({ key: 'old', parts: [], durationMs: 60_000 }) },
      { kind: 'turn', turn: turn({ key: 'turn-1' }) },
    ]
    const mixed = conversationUsage(withOldTurn)
    expect(mixed.calls).toBe(1)
    expect(mixed.outputSpeed).toBeCloseTo(turnUsage(turn()).outputSpeed ?? 0)
    expect(formatTokenCount(2400)).toBe('2.4k')
    expect(formatTokenCount(1_500_000)).toBe('1.5M')
    expect(formatOutputSpeed(32.44)).toBe('32.4 tok/s')
    expect(formatOutputSpeed(null)).toBe('—')
  })
})
