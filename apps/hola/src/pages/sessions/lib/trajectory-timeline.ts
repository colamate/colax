/**
 * @name trajectory-timeline.ts
 * @description 时间线布局：按操作顺序等宽，或按实际耗时压缩空闲。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { TrajectoryKind, TrajectoryModel, TrajectoryRecord } from '@pages/sessions/lib/trajectory'

/** 时间线布局：按操作顺序等宽，或按实际耗时压缩空闲。 */
export type TrajectoryTimelineMode = 'sequence' | 'duration'

/** 时间线里的一个色块。 */
export interface TrajectoryTimelineSpan {
  readonly id: string
  readonly kind: TrajectoryKind
  readonly index: number
  readonly label: string
  readonly lane: number
  /** 在时间线域内的起止位置；单位由 mode 决定。 */
  readonly start: number
  readonly end: number
  readonly durationMs: number | null
}

/** 时间线投影；domain 是完整跨度，用于换算百分比。 */
export interface TrajectoryTimeline {
  readonly spans: readonly TrajectoryTimelineSpan[]
  readonly domain: number
}

/** 三个固定泳道：输入、模型、工具。 */
export const TIMELINE_LANES = ['输入', '模型', '工具'] as const

function laneOf(kind: TrajectoryKind): number {
  if (kind === 'tool') return 2
  if (kind === 'user' || kind === 'stop') return 0
  return 1
}

/**
 * 把轨迹记录投影为时间线色块。
 *
 * sequence 模式每行等宽，便于快速扫视顺序；
 * duration 模式用记录自身的耗时作为宽度并去掉空闲间隔，避免长会话被等待时间压扁。
 *
 * @param model 完整轨迹
 * @param mode 布局模式
 * @returns 时间线；没有记录时返回 null
 */
export function deriveTrajectoryTimeline(
  model: TrajectoryModel,
  mode: TrajectoryTimelineMode,
): TrajectoryTimeline | null {
  if (model.records.length === 0) return null
  const spans: TrajectoryTimelineSpan[] = []
  let cursor = 0

  model.records.forEach((record, index) => {
    const width =
      mode === 'sequence' ? 1 : Math.max(1, Math.round(record.durationMs ?? 0))
    spans.push({
      id: record.id,
      kind: record.kind,
      index,
      label: record.text,
      lane: laneOf(record.kind),
      start: cursor,
      end: cursor + width,
      durationMs: record.durationMs,
    })
    cursor += width
  })

  return { spans, domain: Math.max(1, cursor) }
}

/** 时间线色块占轨道的百分比位置，供绝对定位使用。 */
export function timelinePercent(
  start: number,
  end: number,
  domain: number,
): { left: string; width: string } {
  const safeDomain = domain <= 0 ? 1 : domain
  const left = Math.min(100, Math.max(0, (start / safeDomain) * 100))
  const width = Math.min(100 - left, Math.max(0.4, ((end - start) / safeDomain) * 100))
  return { left: `${String(left)}%`, width: `${String(width)}%` }
}

/** 按记录 id 查找；找不到时返回 null。 */
export function findTrajectoryRecord(
  model: TrajectoryModel,
  id: string | null,
): TrajectoryRecord | null {
  if (id === null) return null
  return model.records.find((record) => record.id === id) ?? null
}
