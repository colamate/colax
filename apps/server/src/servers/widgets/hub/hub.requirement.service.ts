/**
 * @name hub.requirement.service.ts
 * @description Hub / Hola 需求池、幂等投票、评论与管理员分诊状态机。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, asc, desc, eq, sql } from 'drizzle-orm'
import type { z } from 'zod'

import { db } from '@common/database/client.js'
import {
  hubRequirementComments,
  hubRequirements,
  hubRequirementVotes,
} from '@common/database/schema.js'
import { badRequest, forbidden, notFound } from '@common/libs/app-error.js'
import { writeHubAudit } from '@widget/hub/hub.audit.js'
import type {
  CreateHubCommentSchema,
  CreateHubRequirementSchema,
  HubRequirementQuerySchema,
  UpdateHubRequirementSchema,
} from '@widget/hub/hub.schemas.js'

type CreateInput = z.infer<typeof CreateHubRequirementSchema>
type UpdateInput = z.infer<typeof UpdateHubRequirementSchema>
type QueryInput = z.infer<typeof HubRequirementQuerySchema>
type RequirementStatus = typeof hubRequirements.$inferSelect.status

const ALLOWED_TRANSITIONS: Record<RequirementStatus, readonly RequirementStatus[]> = {
  open: ['triaged', 'planned', 'declined'],
  triaged: ['planned', 'in_progress', 'declined'],
  planned: ['in_progress', 'declined'],
  in_progress: ['released', 'declined'],
  released: [],
  declined: [],
}

const requirementNotFound = () => notFound('需求不存在', 'HUB_REQUIREMENT_NOT_FOUND')

/** 需求列表/看板：支持平台、状态、优先级、模块与关键词筛选。 */
export async function listHubRequirements(input: QueryInput) {
  const conditions = []
  if (input.platform !== undefined) conditions.push(eq(hubRequirements.platform, input.platform))
  if (input.status !== undefined) conditions.push(eq(hubRequirements.status, input.status))
  if (input.priority !== undefined) conditions.push(eq(hubRequirements.priority, input.priority))
  if (input.module !== undefined) conditions.push(eq(hubRequirements.module, input.module))
  if (input.q !== undefined && input.q !== '') {
    conditions.push(
      sql`(${hubRequirements.title} LIKE ${`%${input.q}%`} OR ${hubRequirements.description} LIKE ${`%${input.q}%`})`,
    )
  }
  const where = and(...conditions)
  const [rows, counted] = await Promise.all([
    db
      .select()
      .from(hubRequirements)
      .where(where)
      .orderBy(desc(hubRequirements.updatedAt), asc(hubRequirements.id))
      .limit(input.pageSize)
      .offset((input.page - 1) * input.pageSize),
    db
      .select({ value: sql<number>`count(*)` })
      .from(hubRequirements)
      .where(where),
  ])
  return {
    items: rows.map(serializeRequirement),
    total: Number(counted[0]?.value ?? 0),
    page: input.page,
    pageSize: input.pageSize,
  }
}

function serializeRequirement(row: typeof hubRequirements.$inferSelect) {
  return {
    ...row,
    closedAt: row.closedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/** 需求详情与时间倒序评论列表。 */
export async function getHubRequirement(id: string) {
  const [row] = await db.select().from(hubRequirements).where(eq(hubRequirements.id, id)).limit(1)
  if (row === undefined) throw requirementNotFound()
  const comments = await db
    .select()
    .from(hubRequirementComments)
    .where(eq(hubRequirementComments.requirementId, id))
    .orderBy(desc(hubRequirementComments.createdAt))
  return {
    ...serializeRequirement(row),
    comments: comments.map((item) => ({
      ...item,
      createdAt: item.createdAt.toISOString(),
    })),
  }
}

/** 提交需求，归属始终取 JWT `sub`。 */
export async function createHubRequirement(
  submitterId: string,
  input: CreateInput,
  ip?: string | null,
) {
  const id = randomUUID()
  await db.insert(hubRequirements).values({
    id,
    platform: input.platform,
    module: input.module,
    title: input.title,
    description: input.description,
    priority: input.priority,
    submitterId,
  })
  await writeHubAudit({
    actorKind: 'user',
    actorId: submitterId,
    action: 'hub.requirement.create',
    targetKind: 'hub_requirement',
    targetId: id,
    metadata: { platform: input.platform, module: input.module },
    ip,
  })
  return getHubRequirement(id)
}

/** 幂等切换投票：已投则取消，未投则加一票。 */
export async function toggleHubRequirementVote(
  userId: string,
  requirementId: string,
  ip?: string | null,
) {
  const [requirement] = await db
    .select()
    .from(hubRequirements)
    .where(eq(hubRequirements.id, requirementId))
    .limit(1)
  if (requirement === undefined) throw requirementNotFound()
  const [existing] = await db
    .select()
    .from(hubRequirementVotes)
    .where(
      and(
        eq(hubRequirementVotes.requirementId, requirementId),
        eq(hubRequirementVotes.userId, userId),
      ),
    )
    .limit(1)
  const voted = existing === undefined
  await db.transaction(async (tx) => {
    if (voted) {
      await tx.insert(hubRequirementVotes).values({ requirementId, userId })
      await tx
        .update(hubRequirements)
        .set({ voteCount: sql`${hubRequirements.voteCount} + 1` })
        .where(eq(hubRequirements.id, requirementId))
    } else {
      await tx
        .delete(hubRequirementVotes)
        .where(
          and(
            eq(hubRequirementVotes.requirementId, requirementId),
            eq(hubRequirementVotes.userId, userId),
          ),
        )
      await tx
        .update(hubRequirements)
        .set({ voteCount: sql`${hubRequirements.voteCount} - 1` })
        .where(and(eq(hubRequirements.id, requirementId), sql`${hubRequirements.voteCount} > 0`))
    }
  })
  await writeHubAudit({
    actorKind: 'user',
    actorId: userId,
    action: voted ? 'hub.requirement.vote' : 'hub.requirement.unvote',
    targetKind: 'hub_requirement',
    targetId: requirementId,
    ip,
  })
  const [updated] = await db
    .select({ voteCount: hubRequirements.voteCount })
    .from(hubRequirements)
    .where(eq(hubRequirements.id, requirementId))
    .limit(1)
  return { voted, voteCount: Number(updated?.voteCount ?? 0) }
}

/** 发表评论；角色由调用方根据 JWT audience 决定，不接受请求体指定。 */
export async function createHubRequirementComment(
  author: { kind: 'user' | 'manager'; id: string },
  requirementId: string,
  input: z.infer<typeof CreateHubCommentSchema>,
  ip?: string | null,
) {
  const [requirement] = await db
    .select({ id: hubRequirements.id })
    .from(hubRequirements)
    .where(eq(hubRequirements.id, requirementId))
    .limit(1)
  if (requirement === undefined) throw requirementNotFound()
  const id = randomUUID()
  await db.insert(hubRequirementComments).values({
    id,
    requirementId,
    authorId: author.id,
    authorRole: author.kind,
    body: input.body,
  })
  await writeHubAudit({
    actorKind: author.kind,
    actorId: author.id,
    action: 'hub.requirement.comment',
    targetKind: 'hub_requirement',
    targetId: requirementId,
    metadata: { commentId: id },
    ip,
  })
  return { id, createdAt: new Date().toISOString() }
}

/** 管理员分诊与状态流转；declined 必须填写原因。 */
export async function updateHubRequirement(
  reviewerId: string,
  requirementId: string,
  input: UpdateInput,
  ip?: string | null,
) {
  const [row] = await db
    .select()
    .from(hubRequirements)
    .where(eq(hubRequirements.id, requirementId))
    .limit(1)
  if (row === undefined) throw requirementNotFound()
  if (input.status !== undefined && input.status !== row.status) {
    const allowed = ALLOWED_TRANSITIONS[row.status]
    if (!allowed.includes(input.status)) {
      throw badRequest('需求状态流转不合法', 'HUB_REQUIREMENT_STATUS_INVALID')
    }
    if (input.status === 'declined' && (input.reason ?? '').trim() === '') {
      throw badRequest('驳回需求必须填写原因', 'HUB_REQUIREMENT_REASON_REQUIRED')
    }
  }
  const closed =
    input.status === 'released' || input.status === 'declined'
      ? new Date()
      : input.status !== undefined && row.closedAt !== null
        ? null
        : row.closedAt
  await db
    .update(hubRequirements)
    .set({
      status: input.status ?? row.status,
      priority: input.priority ?? row.priority,
      module: input.module ?? row.module,
      assigneeId: input.assigneeId === undefined ? row.assigneeId : input.assigneeId,
      prdRef: input.prdRef === undefined ? row.prdRef : input.prdRef,
      closedAt: closed,
    })
    .where(eq(hubRequirements.id, requirementId))
  await writeHubAudit({
    actorKind: 'manager',
    actorId: reviewerId,
    action: 'hub.requirement.update',
    targetKind: 'hub_requirement',
    targetId: requirementId,
    metadata: { from: row.status, to: input.status ?? row.status, reason: input.reason ?? null },
    ip,
  })
  return getHubRequirement(requirementId)
}

/** 提交人或管理员删除未进入开发态的需求。 */
export async function deleteHubRequirement(
  actor: { kind: 'user' | 'manager'; id: string },
  requirementId: string,
  ip?: string | null,
) {
  const [row] = await db
    .select()
    .from(hubRequirements)
    .where(eq(hubRequirements.id, requirementId))
    .limit(1)
  if (row === undefined) throw requirementNotFound()
  const isOwner = actor.kind === 'user' && row.submitterId === actor.id
  if (!isOwner && actor.kind !== 'manager') {
    throw forbidden('仅提交人或管理员可删除需求', 'HUB_REQUIREMENT_DELETE_FORBIDDEN')
  }
  if (row.status !== 'open' && row.status !== 'declined') {
    throw badRequest('已进入分诊或开发态的需求不可删除', 'HUB_REQUIREMENT_DELETE_FORBIDDEN')
  }
  await db.delete(hubRequirements).where(eq(hubRequirements.id, requirementId))
  await writeHubAudit({
    actorKind: actor.kind,
    actorId: actor.id,
    action: 'hub.requirement.delete',
    targetKind: 'hub_requirement',
    targetId: requirementId,
    metadata: { status: row.status },
    ip,
  })
}
