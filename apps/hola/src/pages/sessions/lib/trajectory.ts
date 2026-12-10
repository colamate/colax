/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { SessionEvent } from '../../../widgets/api/interface/sessions'

/** 轨迹记录类型：与 Harness 的账本语义对齐，但不依赖其内部节点。 */
export type TrajectoryKind = 'user' | 'reasoning' | 'assistant' | 'tool' | 'stop'

/** 一次工具调用的调用与结果。 */
export interface TrajectoryTool {
  readonly callId: string
  readonly name: string
  readonly arguments: string
  readonly output: string | null
  readonly isError: boolean
  readonly status: 'running' | 'done' | 'error'
}

/** 轨迹表里的一行；工具结果并入调用行，不单独成行。 */
export interface TrajectoryRecord {
  readonly id: string
  readonly seq: number
  readonly kind: TrajectoryKind
  /** 1 起的轮次；首个用户消息之前为 0。 */
  readonly turn: number
  readonly step: number
  /** 单行摘要。 */
  readonly text: string
  /** 详情面板使用的完整文本或工具参数。 */
  readonly detail: string
  readonly tool?: TrajectoryTool
  readonly startedAt: number | null
  readonly endedAt: number | null
  readonly durationMs: number | null
  readonly isError: boolean
}

/** 一轮：用户消息 + 其后的助手侧记录。 */
export interface TrajectoryTurn {
  readonly turn: number
  readonly title: string
  readonly records: readonly TrajectoryRecord[]
  readonly startedAt: number | null
  readonly endedAt: number | null
}

/** 轨迹统计，用于底部概览与工具栏。 */
export interface TrajectoryStats {
  readonly turns: number
  readonly steps: number
  readonly tools: number
  readonly errors: number
  /** 各轮自身起止之和；排除轮次之间的空闲（例如隔天继续会话）。 */
  readonly spanMs: number | null
}

/** 轨迹视图的完整投影。 */
export interface TrajectoryModel {
  readonly records: readonly TrajectoryRecord[]
  readonly turns: readonly TrajectoryTurn[]
  readonly stats: TrajectoryStats
  readonly firstAt: number | null
  readonly lastAt: number | null
}

const EMPTY_STATS: TrajectoryStats = { turns: 0, steps: 0, tools: 0, errors: 0, spanMs: null }

const EVENT_KIND: Record<string, TrajectoryKind | undefined> = {
  'chat/user': 'user',
  'chat/reasoning': 'reasoning',
  'chat/assistant': 'assistant',
  'chat/tool-call': 'tool',
  'chat/stop': 'stop',
}

/** 空轨迹：会话尚无事件或加载失败时使用。 */
export const EMPTY_TRAJECTORY: TrajectoryModel = {
  records: [],
  turns: [],
  stats: EMPTY_STATS,
  firstAt: null,
  lastAt: null,
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function parseTime(value: string): number | null {
  const time = Date.parse(value)
  return Number.isFinite(time) ? time : null
}

/** 行内摘要：折叠换行与多余空白，避免把多段正文挤进一行。 */
function summarize(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function minTime(values: readonly (number | null)[]): number | null {
  const known = values.filter((value): value is number => value !== null)
  return known.length === 0 ? null : Math.min(...known)
}

function maxTime(values: readonly (number | null)[]): number | null {
  const known = values.filter((value): value is number => value !== null)
  return known.length === 0 ? null : Math.max(...known)
}

function groupTurns(records: readonly TrajectoryRecord[]): TrajectoryTurn[] {
  const buckets: Array<{ turn: number; title: string; records: TrajectoryRecord[] }> = []
  for (const record of records) {
    const current = buckets[buckets.length - 1]
    if (current !== undefined && current.turn === record.turn) {
      current.records.push(record)
      continue
    }
    buckets.push({
      turn: record.turn,
      title:
        record.kind === 'user'
          ? record.text.slice(0, 80)
          : record.turn === 0
            ? '会话开始'
            : `第 ${record.turn} 轮`,
      records: [record],
    })
  }
  return buckets.map((bucket) => ({
    turn: bucket.turn,
    title: bucket.title,
    records: bucket.records,
    startedAt: minTime(bucket.records.map((record) => record.startedAt)),
    endedAt: maxTime(bucket.records.map((record) => record.endedAt ?? record.startedAt)),
  }))
}

/**
 * 把原始会话事件投影为按轮次组织的轨迹。
 *
 * 工具结果按 `callId` 合并进对应的调用行，并用两者时间差计算耗时；
 * `chat/stop` 沿用当前步骤，不另起一轮。
 *
 * @param events 会话事件，按 seq 升序
 * @returns 轨迹投影；没有可识别事件时返回空模型
 */
export function buildTrajectory(events: readonly SessionEvent[]): TrajectoryModel {
  const records: TrajectoryRecord[] = []
  const tools = new Map<string, number>()
  let turn = 0
  let step = 0
  let lastKind: TrajectoryKind | null = null

  const push = (record: Omit<TrajectoryRecord, 'turn' | 'step'>): void => {
    records.push({ ...record, turn, step })
  }

  for (const event of events) {
    const at = parseTime(event.createdAt)
    switch (event.type) {
      case 'chat/user': {
        turn += 1
        step = 0
        lastKind = null
        const text = textOf(event.payload.text)
        push({
          id: `event-${event.seq}`,
          seq: event.seq,
          kind: 'user',
          text: summarize(text),
          detail: text,
          startedAt: at,
          endedAt: null,
          durationMs: null,
          isError: false,
        })
        break
      }
      case 'chat/reasoning': {
        // 每条 reasoning 属于一次新的模型消息；同一条消息内的正文沿用该步骤。
        step += 1
        const text = textOf(event.payload.text)
        push({
          id: `event-${event.seq}`,
          seq: event.seq,
          kind: 'reasoning',
          text: summarize(text),
          detail: text,
          startedAt: at,
          endedAt: null,
          durationMs: null,
          isError: false,
        })
        break
      }
      case 'chat/assistant': {
        if (lastKind !== 'reasoning') step += 1
        const text = textOf(event.payload.text)
        push({
          id: `event-${event.seq}`,
          seq: event.seq,
          kind: 'assistant',
          text: summarize(text),
          detail: text,
          startedAt: at,
          endedAt: null,
          durationMs: null,
          isError: false,
        })
        break
      }
      case 'chat/tool-call': {
        if (step === 0) step = 1
        const callId = textOf(event.payload.callId)
        if (callId === '') break
        const args = textOf(event.payload.arguments)
        tools.set(callId, records.length)
        push({
          id: `tool-${callId}`,
          seq: event.seq,
          kind: 'tool',
          text: textOf(event.payload.name) || '工具',
          detail: args,
          tool: {
            callId,
            name: textOf(event.payload.name) || '工具',
            arguments: args,
            output: null,
            isError: false,
            status: 'running',
          },
          startedAt: at,
          endedAt: null,
          durationMs: null,
          isError: false,
        })
        break
      }
      case 'chat/tool-result': {
        const callId = textOf(event.payload.callId)
        const index = tools.get(callId)
        if (index === undefined) break
        const record = records[index]
        if (record?.tool === undefined) break
        const isError = event.payload.isError === true
        const endedAt = at
        records[index] = {
          ...record,
          tool: {
            ...record.tool,
            output: textOf(event.payload.output),
            isError,
            status: isError ? 'error' : 'done',
          },
          endedAt,
          durationMs:
            record.startedAt === null || endedAt === null
              ? null
              : Math.max(0, endedAt - record.startedAt),
          isError,
        }
        break
      }
      case 'chat/stop': {
        if (step === 0) step = 1
        push({
          id: `event-${event.seq}`,
          seq: event.seq,
          kind: 'stop',
          text: textOf(event.payload.text) || '已停止生成',
          detail: textOf(event.payload.text) || '已停止生成',
          startedAt: at,
          endedAt: null,
          durationMs: null,
          isError: false,
        })
        break
      }
      default:
        break
    }
    const kind = EVENT_KIND[event.type]
    if (kind !== undefined) lastKind = kind
  }

  if (records.length === 0) return EMPTY_TRAJECTORY

  const turns = groupTurns(records)
  const starts = records.map((record) => record.startedAt).filter((at): at is number => at !== null)
  const ends = records
    .map((record) => record.endedAt ?? record.startedAt)
    .filter((at): at is number => at !== null)
  const firstAt = starts.length === 0 ? null : Math.min(...starts)
  const lastAt = ends.length === 0 ? null : Math.max(...ends)
  const toolRecords = records.filter((record) => record.kind === 'tool')

  return {
    records,
    turns,
    stats: {
      turns: turns.filter((item) => item.turn > 0).length,
      steps: turns.reduce(
        (total, item) => total + Math.max(0, ...item.records.map((record) => record.step)),
        0,
      ),
      tools: toolRecords.length,
      errors: records.filter((record) => record.isError).length,
      spanMs: turns.reduce((total, item) => {
        if (item.startedAt === null || item.endedAt === null) return total
        return total + Math.max(0, item.endedAt - item.startedAt)
      }, 0),
    },
    firstAt,
    lastAt,
  }
}

/** 单条记录是否命中搜索词；参数与结果也参与匹配。 */
export function trajectoryRecordMatches(record: TrajectoryRecord, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (needle === '') return true
  const haystack = [
    record.text,
    record.detail,
    record.tool?.name ?? '',
    record.tool?.arguments ?? '',
    record.tool?.output ?? '',
  ]
    .join('\n')
    .toLowerCase()
  return haystack.includes(needle)
}

/**
 * 按搜索词过滤账本；时间线仍使用未过滤的完整轨迹。
 *
 * @param model 完整轨迹
 * @param query 搜索词，空串表示不过滤
 * @returns 只保留命中记录的轮次
 */
export function filterTrajectory(model: TrajectoryModel, query: string): TrajectoryTurn[] {
  if (query.trim() === '') return [...model.turns]
  return model.turns
    .map((turn) => ({
      ...turn,
      records: turn.records.filter((record) => trajectoryRecordMatches(record, query)),
    }))
    .filter((turn) => turn.records.length > 0)
}

/**
 * 耗时标签：不到 1 秒显示毫秒，超过则显示秒并去掉多余的零。
 *
 * @param milliseconds 毫秒；未知时为 null
 * @returns 可读耗时，未知时返回“—”
 */
export function formatTrajectoryDuration(milliseconds: number | null): string {
  if (milliseconds === null || !Number.isFinite(milliseconds)) return '—'
  const value = Math.max(0, milliseconds)
  if (value < 1000) return `${String(Math.round(value))} 毫秒`
  const seconds = Number((value / 1000).toFixed(value < 10_000 ? 2 : 1))
  return `${String(seconds)} 秒`
}

/**
 * 计时面板使用的本地时刻，保留毫秒。
 *
 * @param milliseconds Unix 毫秒；未知时为 null
 * @returns `HH:mm:ss.SSS`，未知时返回“—”
 */
function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0')
}

export function formatTrajectoryClock(milliseconds: number | null): string {
  if (milliseconds === null || !Number.isFinite(milliseconds)) return '—'
  const date = new Date(milliseconds)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(
    date.getMilliseconds(),
    3,
  )}`
}
