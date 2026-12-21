/**
 * @name session.goal.ts
 * @description 读取会话持久化目标状态。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { and, eq } from 'drizzle-orm'

import { db } from '../../common/database/client.js'
import { holaSessions } from '../../common/database/schema.js'
import { badRequest } from '../../common/libs/app-error.js'

export type GoalStatus = 'active' | 'paused'

export interface SessionGoalState {
  readonly goalText: string | null
  readonly goalStatus: GoalStatus | null
}

/** 读取会话持久化目标状态。 */
export async function readSessionGoal(sessionId: string): Promise<SessionGoalState> {
  const [row] = await db
    .select({ goalText: holaSessions.goalText, goalStatus: holaSessions.goalStatus })
    .from(holaSessions)
    .where(eq(holaSessions.id, sessionId))
    .limit(1)
  return { goalText: row?.goalText ?? null, goalStatus: row?.goalStatus ?? null }
}

/** 设置/修改会话目标，默认恢复为 active。 */
export async function setSessionGoal(
  ownerId: string,
  sessionId: string,
  text: string,
): Promise<SessionGoalState> {
  const trimmed = text.trim()
  if (trimmed === '') {
    throw badRequest('目标内容不能为空', 'GOAL_EMPTY')
  }
  await db
    .update(holaSessions)
    .set({ goalText: trimmed, goalStatus: 'active' })
    .where(and(eq(holaSessions.id, sessionId), eq(holaSessions.ownerId, ownerId)))
  return readSessionGoal(sessionId)
}

/** 暂停/恢复会话目标；未设置目标时拒绝。 */
export async function setSessionGoalStatus(
  ownerId: string,
  sessionId: string,
  status: GoalStatus,
): Promise<SessionGoalState> {
  const current = await readSessionGoal(sessionId)
  if (current.goalText === null || current.goalText.trim() === '') {
    throw badRequest('当前尚未设置目标', 'GOAL_NOT_SET')
  }
  await db
    .update(holaSessions)
    .set({ goalStatus: status })
    .where(and(eq(holaSessions.id, sessionId), eq(holaSessions.ownerId, ownerId)))
  return readSessionGoal(sessionId)
}

/** 清除会话目标。 */
export async function clearSessionGoal(
  ownerId: string,
  sessionId: string,
): Promise<SessionGoalState> {
  await db
    .update(holaSessions)
    .set({ goalText: null, goalStatus: null })
    .where(and(eq(holaSessions.id, sessionId), eq(holaSessions.ownerId, ownerId)))
  return readSessionGoal(sessionId)
}
