/**
 * @name hola-metrics.service.ts
 * @description Hola 运营看板：按当日/按日/按周/按月统计会话用户数与会话次数。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { and, asc, eq, gte, isNull, lt } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { holaSessions, operators, users } from '@common/database/schema.js'

export type DashboardGranularity = 'today' | 'day' | 'week' | 'month'

export interface MetricPoint {
  key: string
  label: string
  start: string
  end: string
  users: number
  sessions: number
}

export interface MetricTotals {
  users: number
  sessions: number
}

export interface DashboardSummary {
  granularity: DashboardGranularity
  from: string
  to: string
  totals: MetricTotals
  points: MetricPoint[]
}

export interface OperatorBreakdown extends MetricTotals {
  operatorId: string | null
  operatorName: string
  operatorCode: string | null
}

export interface OperatorDashboardSummary extends DashboardSummary {
  breakdown: OperatorBreakdown[]
}

interface Bucket {
  key: string
  label: string
  start: Date
  end: Date
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function formatDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function formatMonth(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

function startOfWeek(date: Date): Date {
  const day = (date.getDay() + 6) % 7
  return addDays(startOfDay(date), -day)
}

/**
 * 构造看板时间桶：当日 1 个今日桶、按日近 7 天、按周近 8 周、按月近 6 个月。
 *
 * @param granularity 统计粒度
 * @param now 当前时间（测试可注入）
 * @returns 按时间升序排列的桶
 */
export function buildBuckets(granularity: DashboardGranularity, now: Date): Bucket[] {
  const today = startOfDay(now)
  if (granularity === 'today') {
    return [
      {
        key: formatDay(today),
        label: `今日 ${formatDay(today)}`,
        start: today,
        end: addDays(today, 1),
      },
    ]
  }
  if (granularity === 'day') {
    return Array.from({ length: 7 }, (_, index) => {
      const start = addDays(today, index - 6)
      return {
        key: formatDay(start),
        label: formatDay(start),
        start,
        end: addDays(start, 1),
      }
    })
  }
  if (granularity === 'week') {
    const current = startOfWeek(today)
    return Array.from({ length: 8 }, (_, index) => {
      const start = addDays(current, (index - 7) * 7)
      const end = addDays(start, 7)
      return {
        key: formatDay(start),
        label: `${formatDay(start)} ~ ${formatDay(addDays(start, 6))}`,
        start,
        end,
      }
    })
  }
  return Array.from({ length: 6 }, (_, index) => {
    const offset = index - 5
    const start = new Date(today.getFullYear(), today.getMonth() + offset, 1)
    const end = new Date(today.getFullYear(), today.getMonth() + offset + 1, 1)
    return {
      key: formatMonth(start),
      label: formatMonth(start),
      start,
      end,
    }
  })
}

interface SessionRow {
  ownerId: string
  operatorId: string | null
  createdAt: Date
}

function bucketIndexFor(buckets: readonly Bucket[], createdAt: Date): number {
  for (let index = 0; index < buckets.length; index += 1) {
    const bucket = buckets[index]
    if (bucket !== undefined && createdAt >= bucket.start && createdAt < bucket.end) {
      return index
    }
  }
  return -1
}

function summarize(
  buckets: readonly Bucket[],
  rows: readonly SessionRow[],
  granularity: DashboardGranularity,
): DashboardSummary {
  const pointUsers = buckets.map(() => new Set<string>())
  const pointSessions = buckets.map(() => 0)
  const allUsers = new Set<string>()
  for (const row of rows) {
    const index = bucketIndexFor(buckets, row.createdAt)
    if (index < 0) continue
    pointUsers[index]?.add(row.ownerId)
    pointSessions[index] = (pointSessions[index] ?? 0) + 1
    allUsers.add(row.ownerId)
  }
  const first = buckets[0]
  const last = buckets[buckets.length - 1]
  return {
    granularity,
    from: first?.start.toISOString() ?? '',
    to: last?.end.toISOString() ?? '',
    totals: { users: allUsers.size, sessions: rows.length },
    points: buckets.map((bucket, index) => ({
      key: bucket.key,
      label: bucket.label,
      start: bucket.start.toISOString(),
      end: bucket.end.toISOString(),
      users: pointUsers[index]?.size ?? 0,
      sessions: pointSessions[index] ?? 0,
    })),
  }
}

async function loadRangeRows(
  buckets: readonly Bucket[],
  operatorId?: string,
): Promise<SessionRow[]> {
  const first = buckets[0]
  const last = buckets[buckets.length - 1]
  if (first === undefined || last === undefined) return []
  const conditions = [
    isNull(holaSessions.deletedAt),
    gte(holaSessions.createdAt, first.start),
    lt(holaSessions.createdAt, last.end),
  ]
  if (operatorId !== undefined) {
    conditions.push(eq(users.operatorId, operatorId))
  }
  return db
    .select({
      ownerId: holaSessions.ownerId,
      operatorId: users.operatorId,
      createdAt: holaSessions.createdAt,
    })
    .from(holaSessions)
    .innerJoin(users, eq(holaSessions.ownerId, users.id))
    .where(and(...conditions))
}

/**
 * Hola 会话看板：返回总体指标与按时间桶序列。
 *
 * @param granularity 统计粒度
 * @param now 当前时间（测试可注入）
 * @returns 看板汇总
 */
export async function getSessionDashboard(
  granularity: DashboardGranularity,
  now: Date = new Date(),
): Promise<DashboardSummary> {
  const buckets = buildBuckets(granularity, now)
  const rows = await loadRangeRows(buckets)
  return summarize(buckets, rows, granularity)
}

/**
 * 运营商看板：返回总体指标、时间桶序列以及按运营商拆分。
 *
 * @param granularity 统计粒度
 * @param operatorId 可选运营商筛选
 * @param now 当前时间（测试可注入）
 * @returns 运营商看板汇总
 */
export async function getOperatorDashboard(
  granularity: DashboardGranularity,
  operatorId?: string,
  now: Date = new Date(),
): Promise<OperatorDashboardSummary> {
  const buckets = buildBuckets(granularity, now)
  const rows = await loadRangeRows(buckets, operatorId)
  const summary = summarize(buckets, rows, granularity)
  const operatorRows = await db
    .select({ id: operators.id, code: operators.code, name: operators.name })
    .from(operators)
    .orderBy(asc(operators.name))
  const visibleOperators =
    operatorId === undefined ? operatorRows : operatorRows.filter((item) => item.id === operatorId)
  const map = new Map<
    string,
    {
      operatorId: string | null
      operatorName: string
      operatorCode: string | null
      users: Set<string>
      sessions: number
    }
  >()
  for (const item of visibleOperators) {
    map.set(item.id, {
      operatorId: item.id,
      operatorName: item.name,
      operatorCode: item.code,
      users: new Set(),
      sessions: 0,
    })
  }
  if (operatorId === undefined) {
    map.set('__none', {
      operatorId: null,
      operatorName: '未归属运营商',
      operatorCode: null,
      users: new Set(),
      sessions: 0,
    })
  }
  for (const row of rows) {
    const key = row.operatorId ?? '__none'
    let entry = map.get(key)
    if (entry === undefined) {
      entry = {
        operatorId: row.operatorId,
        operatorName: row.operatorId ?? '未归属运营商',
        operatorCode: null,
        users: new Set(),
        sessions: 0,
      }
      map.set(key, entry)
    }
    entry.users.add(row.ownerId)
    entry.sessions += 1
  }
  const breakdown: OperatorBreakdown[] = [...map.values()]
    .map((entry) => ({
      operatorId: entry.operatorId,
      operatorName: entry.operatorName,
      operatorCode: entry.operatorCode,
      users: entry.users.size,
      sessions: entry.sessions,
    }))
    .toSorted((left, right) => right.sessions - left.sessions)
  return { ...summary, breakdown }
}
