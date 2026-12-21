/**
 * @name turn-stats.ts
 * @description 单轮或整段会话的用量与性能统计。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  toolDurationMs,
  type AssistantTurn,
  type ConversationItem,
} from '../../../widgets/lib/chat-turns'

/** 单轮或整段会话的用量与性能统计。 */
export interface UsageStats {
  /** 产生用量的模型回复条数。 */
  readonly calls: number
  readonly inputTokens: number
  readonly outputTokens: number
  readonly totalTokens: number
  readonly cacheReadTokens: number
  readonly toolMs: number
  readonly durationMs: number
  /** 输出 token / 秒；无有效时长或输出时为空。 */
  readonly outputSpeed: number | null
  /** 缓存读取 / 输入 token；无输入时为空。 */
  readonly cacheRate: number | null
}

const EMPTY: UsageStats = {
  calls: 0,
  inputTokens: 0,
  outputTokens: 0,
  totalTokens: 0,
  cacheReadTokens: 0,
  toolMs: 0,
  durationMs: 0,
  outputSpeed: null,
  cacheRate: null,
}

/**
 * 汇总一轮的 token 用量、工具耗时与输出速度。
 *
 * @param turn 已投影的助手轮次
 * @returns 用量与性能统计；没有用量时数值字段为 0、速度为 null
 */
export function turnUsage(turn: AssistantTurn): UsageStats {
  let calls = 0
  let inputTokens = 0
  let outputTokens = 0
  let totalTokens = 0
  let cacheReadTokens = 0
  let toolMs = 0
  for (const part of turn.parts) {
    if (part.kind === 'reply') {
      const usage = part.message.usage
      if (usage !== undefined) {
        calls += 1
        inputTokens += usage.inputTokens
        outputTokens += usage.outputTokens
        totalTokens += usage.totalTokens
        cacheReadTokens += usage.cacheReadTokens ?? 0
      }
    } else if (part.kind === 'group') {
      for (const row of part.group.rows) {
        if (row.kind !== 'tool') continue
        toolMs += toolDurationMs(row.message) ?? 0
      }
    }
  }
  const durationMs = turn.completed && turn.durationMs !== null ? Math.max(0, turn.durationMs) : 0
  const effectiveMs = Math.max(1, durationMs - toolMs)
  return {
    calls,
    inputTokens,
    outputTokens,
    totalTokens,
    cacheReadTokens,
    toolMs,
    durationMs,
    outputSpeed: outputTokens > 0 && durationMs > 0 ? outputTokens / (effectiveMs / 1000) : null,
    cacheRate: inputTokens > 0 ? cacheReadTokens / inputTokens : null,
  }
}

/**
 * 汇总整段会话的用量与性能统计；用于输入区上方的会话统计条。
 *
 * @param conversation 投影后的对话条目
 * @returns 会话级统计；无可用轮次时返回全零统计
 */
export function conversationUsage(conversation: readonly ConversationItem[]): UsageStats {
  let stats = EMPTY
  for (const entry of conversation) {
    if (entry.kind !== 'turn') continue
    const next = turnUsage(entry.turn)
    stats = {
      calls: stats.calls + next.calls,
      inputTokens: stats.inputTokens + next.inputTokens,
      outputTokens: stats.outputTokens + next.outputTokens,
      totalTokens: stats.totalTokens + next.totalTokens,
      cacheReadTokens: stats.cacheReadTokens + next.cacheReadTokens,
      toolMs: stats.toolMs + next.toolMs,
      durationMs: stats.durationMs + next.durationMs,
      outputSpeed: null,
      cacheRate: null,
    }
  }
  return {
    ...stats,
    outputSpeed:
      stats.outputTokens > 0 && stats.durationMs > 0
        ? stats.outputTokens / (Math.max(1, stats.durationMs - stats.toolMs) / 1000)
        : null,
    cacheRate: stats.inputTokens > 0 ? stats.cacheReadTokens / stats.inputTokens : null,
  }
}

/**
 * 紧凑 token 数量：<1000 原样，≥1000 用 k，≥1M 用 M。
 *
 * @param value 非负 token 数
 * @returns 格式化文本
 */
export function formatTokenCount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0'
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) {
    const digits = value >= 100_000 ? 0 : 1
    return `${(value / 1_000).toFixed(digits)}k`
  }
  return String(Math.round(value))
}

/**
 * 输出速度标签。
 *
 * @param speed 每秒输出 token；null 表示不可用
 * @returns 如 `32.4 tok/s`
 */
export function formatOutputSpeed(speed: number | null): string {
  if (speed === null || !Number.isFinite(speed) || speed <= 0) return '—'
  const value = speed >= 100 ? speed.toFixed(0) : speed.toFixed(1)
  return `${value} tok/s`
}
