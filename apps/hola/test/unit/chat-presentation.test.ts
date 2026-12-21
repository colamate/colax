/**
 * @name chat-presentation.test.ts
 * @description 自动化测试：对话展示策略
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { describe, expect, it } from 'vitest'

import {
  canCollapseTurn,
  chatPresentationOf,
  defaultGroupExpanded,
  defaultTurnExpanded,
  shouldShowProcess,
  visibleReplies,
} from '@/pages/sessions/lib/chat-presentation'
import { DEFAULT_PREFERENCES } from '@/common/config/preferences'
import type { AssistantTurn } from '@/widgets/lib/chat-turns'

function turn(completed = true): AssistantTurn {
  return {
    key: 'turn-1',
    user: {
      id: 1,
      role: 'user',
      text: '你好',
      createdAt: '2026-12-16T03:00:00.000Z',
    },
    parts: [],
    stopped: null,
    error: null,
    startedAt: '2026-12-16T03:00:00.000Z',
    endedAt: '2026-12-16T03:00:01.000Z',
    durationMs: 1000,
    completed,
    toolCount: 0,
    stepCount: 1,
    lastReplyId: null,
  }
}

const base = chatPresentationOf(DEFAULT_PREFERENCES)

describe('对话展示策略', () => {
  it('默认档位：运行中展开、完成后折叠；出错/空结果保留过程', () => {
    expect(defaultTurnExpanded(turn(false), base, false)).toBe(true)
    expect(defaultTurnExpanded(turn(), base, false)).toBe(false)
    expect(defaultGroupExpanded(turn(), 'reply', base, false)).toBe(false)
    expect(defaultGroupExpanded(turn(), 'error', base, false)).toBe(true)
  })

  it('detailed/verbose 默认展开，compact 隐藏正常已完成过程', () => {
    const detailed = { ...base, transcriptMode: 'detailed' as const }
    const verbose = { ...base, transcriptMode: 'verbose' as const }
    const compact = { ...base, transcriptMode: 'compact' as const }
    expect(defaultTurnExpanded(turn(), detailed, false)).toBe(true)
    expect(defaultGroupExpanded(turn(), 'reply', detailed, false)).toBe(true)
    expect(defaultTurnExpanded(turn(), verbose, false)).toBe(true)
    expect(canCollapseTurn(verbose)).toBe(false)
    expect(canCollapseTurn(detailed)).toBe(true)
    expect(defaultTurnExpanded(turn(), compact, false)).toBe(false)
    expect(defaultGroupExpanded(turn(false), 'reply', compact, false)).toBe(false)
    expect(shouldShowProcess(turn(), 'reply', compact)).toBe(false)
    expect(defaultGroupExpanded(turn(), 'error', compact, false)).toBe(true)
    expect(shouldShowProcess(turn(), 'error', compact)).toBe(true)
  })

  it('next-input 时机下最新一轮完成后保持展开，出现下一轮才收起', () => {
    const nextInput = { ...base, collapseTiming: 'next-input' as const }
    expect(defaultTurnExpanded(turn(), nextInput, true)).toBe(true)
    expect(defaultTurnExpanded(turn(), nextInput, false)).toBe(false)
    expect(defaultGroupExpanded(turn(), 'reply', nextInput, true)).toBe(true)
  })

  it('foldedReplies=final 折叠时只保留最后一条回复', () => {
    const replies = ['一', '二', '三']
    expect(visibleReplies(replies, true, base)).toEqual(replies)
    expect(visibleReplies(replies, true, { ...base, foldedReplies: 'final' })).toEqual(['三'])
    expect(visibleReplies(replies, false, { ...base, foldedReplies: 'final' })).toEqual(replies)
  })
})
