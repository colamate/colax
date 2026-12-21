/**
 * @name automations.service.ts
 * @description 列出当前用户的自动化任务（含最近 10 条运行记录）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, desc, eq, inArray, lte } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '@common/database/client.js'
import { holaAutomationRuns, holaAutomations } from '@common/database/schema.js'
import { notFound } from '@common/libs/app-error.js'
import { nextRunAt } from '@widget/openbot/automations/automations.time.js'
import type {
  CreateAutomationSchema,
  UpdateAutomationSchema,
} from '@widget/openbot/automations/automations.schemas.js'

type CreateInput = z.infer<typeof CreateAutomationSchema>
type UpdateInput = z.infer<typeof UpdateAutomationSchema>

export interface AutomationRunItem {
  readonly id: string
  readonly status: 'success' | 'error'
  readonly message: string | null
  readonly createdAt: string
}

export interface AutomationItem {
  readonly id: string
  readonly title: string
  readonly prompt: string
  readonly intervalMinutes: number
  readonly enabled: boolean
  readonly lastRunAt: string | null
  readonly nextRunAt: string | null
  readonly updatedAt: string
  readonly runs: readonly AutomationRunItem[]
}

function mapRun(row: typeof holaAutomationRuns.$inferSelect): AutomationRunItem {
  return {
    id: row.id,
    status: row.status,
    message: row.message,
    createdAt: row.createdAt.toISOString(),
  }
}

async function ownedAutomation(ownerId: string, id: string) {
  const [row] = await db
    .select()
    .from(holaAutomations)
    .where(and(eq(holaAutomations.id, id), eq(holaAutomations.ownerId, ownerId)))
    .limit(1)
  if (row === undefined) throw notFound('Automation not found', 'AUTOMATION_NOT_FOUND')
  return row
}

async function itemOf(
  row: typeof holaAutomations.$inferSelect,
  runs: readonly AutomationRunItem[],
): Promise<AutomationItem> {
  return {
    id: row.id,
    title: row.title,
    prompt: row.prompt,
    intervalMinutes: row.intervalMinutes,
    enabled: row.enabled,
    lastRunAt: row.lastRunAt?.toISOString() ?? null,
    nextRunAt: row.nextRunAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
    runs,
  }
}

/** 列出当前用户的自动化任务（含最近 10 条运行记录）。 */
export async function listAutomations(ownerId: string): Promise<AutomationItem[]> {
  const rows = await db
    .select()
    .from(holaAutomations)
    .where(eq(holaAutomations.ownerId, ownerId))
    .orderBy(desc(holaAutomations.updatedAt))
  if (rows.length === 0) return []
  const runs = await db
    .select()
    .from(holaAutomationRuns)
    .where(
      inArray(
        holaAutomationRuns.automationId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(desc(holaAutomationRuns.createdAt))
  const grouped = new Map<string, AutomationRunItem[]>()
  for (const run of runs) {
    const list = grouped.get(run.automationId) ?? []
    if (list.length < 10) list.push(mapRun(run))
    grouped.set(run.automationId, list)
  }
  return Promise.all(rows.map((row) => itemOf(row, grouped.get(row.id) ?? [])))
}

export async function createAutomation(
  ownerId: string,
  input: CreateInput,
): Promise<AutomationItem> {
  const id = randomUUID()
  const now = new Date()
  const enabled = input.enabled ?? true
  await db.insert(holaAutomations).values({
    id,
    ownerId,
    title: input.title,
    prompt: input.prompt,
    intervalMinutes: input.intervalMinutes,
    enabled,
    nextRunAt: enabled ? nextRunAt(now, input.intervalMinutes) : null,
  })
  return itemOf(await ownedAutomation(ownerId, id), [])
}

export async function updateAutomation(
  ownerId: string,
  id: string,
  input: UpdateInput,
): Promise<AutomationItem> {
  const current = await ownedAutomation(ownerId, id)
  const enabled = input.enabled ?? current.enabled
  const intervalMinutes = input.intervalMinutes ?? current.intervalMinutes
  const shouldRecompute = input.enabled !== undefined || input.intervalMinutes !== undefined
  await db
    .update(holaAutomations)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.prompt !== undefined ? { prompt: input.prompt } : {}),
      ...(input.intervalMinutes !== undefined ? { intervalMinutes: input.intervalMinutes } : {}),
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      ...(shouldRecompute
        ? { nextRunAt: enabled ? nextRunAt(new Date(), intervalMinutes) : null }
        : {}),
    })
    .where(and(eq(holaAutomations.id, id), eq(holaAutomations.ownerId, ownerId)))
  const updated = await ownedAutomation(ownerId, id)
  const runs = await db
    .select()
    .from(holaAutomationRuns)
    .where(eq(holaAutomationRuns.automationId, id))
    .orderBy(desc(holaAutomationRuns.createdAt))
    .limit(10)
  return itemOf(updated, runs.map(mapRun))
}

export async function deleteAutomation(ownerId: string, id: string): Promise<void> {
  await ownedAutomation(ownerId, id)
  await db
    .delete(holaAutomations)
    .where(and(eq(holaAutomations.id, id), eq(holaAutomations.ownerId, ownerId)))
}

/** 立即运行任务：记录一次本地触发日志并推进下次运行时间。 */
export async function runAutomation(
  ownerId: string,
  id: string,
): Promise<{ automation: AutomationItem; run: AutomationRunItem }> {
  const current = await ownedAutomation(ownerId, id)
  const now = new Date()
  const runId = randomUUID()
  const message = `已记录手动触发：${current.prompt.slice(0, 80)}`
  await db.transaction(async (tx) => {
    await tx.insert(holaAutomationRuns).values({
      id: runId,
      automationId: id,
      status: 'success',
      message,
      createdAt: now,
    })
    await tx
      .update(holaAutomations)
      .set({
        lastRunAt: now,
        nextRunAt: current.enabled ? nextRunAt(now, current.intervalMinutes) : null,
      })
      .where(and(eq(holaAutomations.id, id), eq(holaAutomations.ownerId, ownerId)))
  })
  const updated = await ownedAutomation(ownerId, id)
  const [runRow] = await db
    .select()
    .from(holaAutomationRuns)
    .where(eq(holaAutomationRuns.id, runId))
    .limit(1)
  const runs = await db
    .select()
    .from(holaAutomationRuns)
    .where(eq(holaAutomationRuns.automationId, id))
    .orderBy(desc(holaAutomationRuns.createdAt))
    .limit(10)
  return {
    automation: await itemOf(updated, runs.map(mapRun)),
    run: mapRun(runRow!),
  }
}

/** 扫描到期且启用的任务并记录触发结果，推进 nextRunAt。 */
export async function runDueAutomations(now = new Date()): Promise<number> {
  const due = await db
    .select()
    .from(holaAutomations)
    .where(and(eq(holaAutomations.enabled, true), lte(holaAutomations.nextRunAt, now)))
  for (const item of due) {
    const runId = randomUUID()
    const message = `定时触发：${item.prompt.slice(0, 80)}`
    await db.transaction(async (tx) => {
      await tx.insert(holaAutomationRuns).values({
        id: runId,
        automationId: item.id,
        status: 'success',
        message,
        createdAt: now,
      })
      await tx
        .update(holaAutomations)
        .set({ lastRunAt: now, nextRunAt: nextRunAt(now, item.intervalMinutes) })
        .where(eq(holaAutomations.id, item.id))
    })
  }
  return due.length
}

let sweeper: NodeJS.Timeout | undefined

/** 启动自动化任务扫描器（30 秒一次，不阻塞进程退出）。 */
export function startAutomationSweeper(): void {
  if (sweeper !== undefined) return
  sweeper = setInterval(() => {
    void runDueAutomations().catch(() => undefined)
  }, 30_000)
  sweeper.unref()
}

export function stopAutomationSweeper(): void {
  if (sweeper !== undefined) {
    clearInterval(sweeper)
    sweeper = undefined
  }
}
