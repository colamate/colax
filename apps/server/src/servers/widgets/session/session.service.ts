/**
 * @name session.service.ts
 * @description 草稿会话的默认标题；只有它会在首条用户消息后被自动标题覆盖。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { randomUUID } from 'node:crypto'

import { and, asc, desc, eq, inArray, isNull, like, sql } from 'drizzle-orm'
import type { z } from 'zod'

import { db, isSqliteDialect, queryRows } from '@common/database/client.js'
import {
  holaSessionAgents,
  holaSessionAttachments,
  holaSessionEvents,
  holaSessions,
} from '@common/database/schema.js'
import { badRequest, notFound } from '@common/libs/app-error.js'
import { nextPlanMode } from '@widget/chat/chat.plan.js'
import { assertAgentRefs, assertProjectRef, ownedProject } from '@widget/openbot/shared.js'
import type {
  AppendEventSchema,
  CreateSessionSchema,
  ListSessionsQuerySchema,
  SessionPermissionPreset,
  UpdateSessionSchema,
} from '@widget/session/session.schemas.js'
import {
  ensureSessionWorkspace,
  removeSessionWorkspace,
} from '@widget/session/session.workspace.js'
import {
  assertCloudWorkspaceDirectory,
  isCloudWorkspace,
} from '@widget/workspace/cloud-workspace.service.js'

type CreateInput = z.infer<typeof CreateSessionSchema>
type UpdateInput = z.infer<typeof UpdateSessionSchema>
type AppendInput = z.infer<typeof AppendEventSchema>
type ListInput = z.infer<typeof ListSessionsQuerySchema>

/** 草稿会话的默认标题；只有它会在首条用户消息后被自动标题覆盖。 */
export const DEFAULT_SESSION_TITLE = '新对话'
const TITLE_MAX_LENGTH = 20

/** 取首条消息生成 ≤20 字标题，折叠换行与连续空白。 */
export function deriveSessionTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  const characters = Array.from(clean)
  if (characters.length <= TITLE_MAX_LENGTH) {
    return clean
  }
  return `${characters.slice(0, TITLE_MAX_LENGTH - 1).join('')}…`
}
type AttachmentInput = NonNullable<CreateInput['attachments']>[number]

/**
 * 本服务的所有查询都必须带 `ownerId`。
 * 路由从已验证 JWT 的 `sub` 取值，绝不接受客户端传入，确保用户只能读写自己的会话。
 */
async function ownedSession(ownerId: string, sessionId: string) {
  const [row] = await db
    .select()
    .from(holaSessions)
    .where(
      and(
        eq(holaSessions.id, sessionId),
        eq(holaSessions.ownerId, ownerId),
        isNull(holaSessions.deletedAt),
      ),
    )
    .limit(1)

  // 他人的会话必须与不存在完全一致，不能通过状态码泄露资源是否存在。
  if (!row) {
    throw notFound('Session not found', 'SESSION_NOT_FOUND')
  }
  return row
}

/** 会话行，附带成员 Agent 与附件索引。 */
export async function getSession(ownerId: string, sessionId: string) {
  const session = await ownedSession(ownerId, sessionId)
  const [members, attachments] = await Promise.all([
    db
      .select({ agentId: holaSessionAgents.agentId })
      .from(holaSessionAgents)
      .where(eq(holaSessionAgents.sessionId, sessionId)),
    db
      .select()
      .from(holaSessionAttachments)
      .where(eq(holaSessionAttachments.sessionId, sessionId))
      // createdAt 只有秒级精度，同批插入会并列；用名称兜底，保证多次读取顺序稳定。
      .orderBy(asc(holaSessionAttachments.createdAt), asc(holaSessionAttachments.name)),
  ])
  return {
    ...session,
    agentIds: members.map((member) => member.agentId),
    attachments,
  }
}

export async function searchSessions(
  ownerId: string,
  query: string,
  limit = 30,
): Promise<
  Array<
    typeof holaSessions.$inferSelect & { searchMatch: { eventId: number; snippet: string } | null }
  >
> {
  const term = `%${query.trim()}%`
  if (term === '%%') {
    return []
  }

  const titleRows = await db
    .select({ id: holaSessions.id })
    .from(holaSessions)
    .where(
      and(
        eq(holaSessions.ownerId, ownerId),
        isNull(holaSessions.deletedAt),
        like(holaSessions.title, term),
      ),
    )

  const matchedEvents = await db
    .select({
      id: holaSessionEvents.id,
      sessionId: holaSessionEvents.sessionId,
      type: holaSessionEvents.type,
      payload: holaSessionEvents.payload,
    })
    .from(holaSessionEvents)
    .innerJoin(holaSessions, eq(holaSessionEvents.sessionId, holaSessions.id))
    .where(
      and(
        eq(holaSessions.ownerId, ownerId),
        isNull(holaSessions.deletedAt),
        isSqliteDialect
          ? sql`CAST(${holaSessionEvents.payload} AS TEXT) LIKE ${term}`
          : sql`CAST(${holaSessionEvents.payload} AS CHAR) LIKE ${term}`,
      ),
    )
    .orderBy(asc(holaSessionEvents.id))
    .limit(limit * 10)

  const matchesBySession = new Map<string, { eventId: number; snippet: string }>()
  for (const event of matchedEvents) {
    if (matchesBySession.has(event.sessionId)) {
      continue
    }
    matchesBySession.set(event.sessionId, {
      eventId: event.id,
      snippet: snippetFromPayload(event.payload, query.trim()),
    })
  }

  const ids = [...new Set([...titleRows.map((row) => row.id), ...matchesBySession.keys()])].slice(
    0,
    limit,
  )
  if (ids.length === 0) {
    return []
  }

  const rows = await db
    .select()
    .from(holaSessions)
    .where(
      and(
        eq(holaSessions.ownerId, ownerId),
        isNull(holaSessions.deletedAt),
        inArray(holaSessions.id, ids),
      ),
    )
  const byId = new Map(rows.map((row) => [row.id, row]))
  return ids
    .map((id) => byId.get(id))
    .filter((row): row is typeof holaSessions.$inferSelect => row !== undefined)
    .map((row) => ({
      ...row,
      searchMatch: matchesBySession.get(row.id) ?? null,
    }))
}

function snippetFromPayload(payload: unknown, term: string): string {
  const record =
    typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : {}
  const preferred =
    (typeof record.text === 'string' && record.text) ||
    (typeof record.title === 'string' && record.title) ||
    (typeof record.name === 'string' && record.name) ||
    JSON.stringify(payload)
  const haystack = preferred.replace(/\s+/g, ' ')
  const index = haystack.toLowerCase().indexOf(term.toLowerCase())
  if (index < 0) {
    return haystack.slice(0, 80)
  }
  const start = Math.max(0, index - 40)
  const end = Math.min(haystack.length, index + term.length + 40)
  const prefix = start > 0 ? '…' : ''
  const suffix = end < haystack.length ? '…' : ''
  return `${prefix}${haystack.slice(start, end).trim()}${suffix}`
}

/**
 * 将 Harness 侧（`dsh_sessions`）中归属当前用户的会话同步到产品表，实现 M3 映射的最小可见性。
 * 仅在表存在时执行；任一错误都静默降级，不影响产品会话列表。
 *
 * @param ownerId 当前用户
 */
async function syncHarnessSessions(ownerId: string): Promise<void> {
  try {
    const rows = await queryRows<Record<string, unknown>>(
      'SELECT id, header, updated_at FROM dsh_sessions WHERE user_id = ?',
      [ownerId],
    )
    for (const row of rows) {
      const rawId = String(row.id ?? '')
      const holaId = rawId.startsWith('session-') ? rawId.slice('session-'.length) : rawId
      if (holaId === '' || holaId.length > 36) continue
      const [existing] = await db
        .select({ id: holaSessions.id })
        .from(holaSessions)
        .where(and(eq(holaSessions.id, holaId), eq(holaSessions.ownerId, ownerId)))
        .limit(1)
      if (existing !== undefined) continue
      const header =
        typeof row.header === 'string'
          ? (JSON.parse(row.header) as Record<string, unknown>)
          : (row.header as Record<string, unknown> | null)
      const workspaceDir = typeof header?.cwd === 'string' ? header.cwd : null
      const createdAt =
        typeof header?.createdAt === 'number' ? new Date(header.createdAt) : undefined
      await db.insert(holaSessions).values({
        id: holaId,
        ownerId,
        title: 'Harness 会话',
        providerKind: null,
        model: null,
        workspaceDir,
        ...(createdAt === undefined ? {} : { createdAt }),
      })
    }
  } catch {
    // dsh_sessions 可能不存在或暂不可用；保持产品列表可用。
  }
}

export async function listSessions(ownerId: string, query: ListInput = {}) {
  await syncHarnessSessions(ownerId)
  const conditions = [eq(holaSessions.ownerId, ownerId), isNull(holaSessions.deletedAt)]
  if (query.status !== undefined) {
    conditions.push(eq(holaSessions.status, query.status))
  }
  if (query.projectId !== undefined) {
    conditions.push(eq(holaSessions.projectId, query.projectId))
  }

  // U-01：界面上「新对话」草稿在首次发送前不应出现在历史列表。
  // 只隐藏默认标题且没有任何 chat/user 事件的记录；显式命名的会话保持可见。
  conditions.push(
    sql`not (${holaSessions.title} = ${DEFAULT_SESSION_TITLE} and not exists (
      select 1 from ${holaSessionEvents}
      where ${holaSessionEvents.sessionId} = ${holaSessions.id}
        and ${holaSessionEvents.type} = 'chat/user'
    ))`,
  )

  const rows = await db
    .select()
    .from(holaSessions)
    .where(and(...conditions))
    .orderBy(desc(holaSessions.pinned), desc(holaSessions.updatedAt))

  // 旧数据（修复前创建）仍停在默认标题；用首条用户消息补齐，避免历史里一直显示「新对话」。
  for (const row of rows) {
    if (row.title !== DEFAULT_SESSION_TITLE) continue
    const [first] = await db
      .select({ payload: holaSessionEvents.payload })
      .from(holaSessionEvents)
      .where(and(eq(holaSessionEvents.sessionId, row.id), eq(holaSessionEvents.type, 'chat/user')))
      .orderBy(asc(holaSessionEvents.seq))
      .limit(1)
    const text = first?.payload.text
    if (typeof text === 'string' && text.trim() !== '') {
      row.title = deriveSessionTitle(text)
      await db
        .update(holaSessions)
        .set({ title: row.title })
        .where(and(eq(holaSessions.id, row.id), eq(holaSessions.ownerId, ownerId)))
    }
  }

  return rows
}

async function insertMembers(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  sessionId: string,
  agentIds: readonly string[],
): Promise<void> {
  if (agentIds.length === 0) {
    return
  }
  await tx.insert(holaSessionAgents).values(agentIds.map((agentId) => ({ sessionId, agentId })))
}

async function insertAttachments(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  sessionId: string,
  attachments: readonly AttachmentInput[],
): Promise<void> {
  if (attachments.length === 0) {
    return
  }
  await tx.insert(holaSessionAttachments).values(
    attachments.map((attachment) => ({
      id: randomUUID(),
      sessionId,
      name: attachment.name,
      path: attachment.path,
      kind: attachment.kind ?? 'file',
      size: attachment.size,
    })),
  )
}

/** 所选工作区的本机目录；未选择工作区时返回 null。 */
async function projectWorkspacePath(
  ownerId: string,
  projectId: string | null | undefined,
): Promise<string | null> {
  if (projectId === null || projectId === undefined) {
    return null
  }
  return (await ownedProject(ownerId, projectId)).path
}

/**
 * 会话默认目录：有工作区时跟随工作区目录，否则使用服务端托管目录。
 * 只读部署无法创建托管目录时回退 null，由运行时回退到仓库根目录。
 */
async function defaultWorkspaceDir(
  ownerId: string,
  sessionId: string,
  projectPath: string | null,
): Promise<string | null> {
  if (projectPath !== null) {
    return projectPath
  }
  return ensureSessionWorkspace(ownerId, sessionId).catch(() => null)
}

export async function createSession(ownerId: string, input: CreateInput) {
  const rawProjectPath = await projectWorkspacePath(ownerId, input.projectId)
  if (input.agentIds !== undefined) {
    await assertAgentRefs(ownerId, input.agentIds)
  }

  const id = randomUUID()
  const cloud = isCloudWorkspace()
  const projectPath =
    cloud && rawProjectPath !== null
      ? await assertCloudWorkspaceDirectory(ownerId, rawProjectPath)
      : rawProjectPath
  // 云端显式指定的目录必须落在个人目录内且已存在；本地保持原有行为以兼容测试路径。
  const explicitWorkspaceDir =
    input.workspaceDir === undefined || input.workspaceDir === null
      ? undefined
      : cloud
        ? await assertCloudWorkspaceDirectory(ownerId, input.workspaceDir)
        : input.workspaceDir
  // 未指定目录的会话跟随工作区目录；没有工作区则使用独立托管目录。
  const workspaceDir = explicitWorkspaceDir ?? (await defaultWorkspaceDir(ownerId, id, projectPath))
  await db.transaction(async (tx) => {
    await tx.insert(holaSessions).values({
      id,
      ownerId,
      title: input.title ?? DEFAULT_SESSION_TITLE,
      providerKind: input.providerKind,
      model: input.model,
      reasoningEffort: input.reasoningEffort ?? null,
      contextWindow: input.contextWindow ?? null,
      maxOutput: input.maxOutput ?? null,
      projectId: input.projectId,
      workspaceDir,
      permissionPreset: input.permissionPreset ?? null,
    })
    await insertMembers(tx, id, input.agentIds ?? [])
    await insertAttachments(tx, id, input.attachments ?? [])
  })

  return getSession(ownerId, id)
}

export type SessionPlanStatus = 'pending' | 'approved' | 'rejected' | 'dismissed'

export interface SessionPlanState {
  readonly planMode: boolean
  readonly planDocument: string | null
  readonly planStatus: SessionPlanStatus | null
}

async function readPlanState(sessionId: string): Promise<SessionPlanState> {
  const [row] = await db
    .select({
      planMode: holaSessions.planMode,
      planDocument: holaSessions.planDocument,
      planStatus: holaSessions.planStatus,
    })
    .from(holaSessions)
    .where(eq(holaSessions.id, sessionId))
    .limit(1)
  return {
    planMode: row?.planMode ?? false,
    planDocument: row?.planDocument ?? null,
    planStatus: row?.planStatus ?? null,
  }
}

/** 读取会话的当前计划模式开关（streamChat 判断是否需要保存计划文档）。 */
export async function getSessionPlanMode(sessionId: string): Promise<boolean> {
  return (await readPlanState(sessionId)).planMode
}

/**
 * 切换/设置会话计划模式；`/plan` 无参数时翻转，有 on/off 时显式设置。
 *
 * @returns 更新后的计划模式
 */
export async function toggleSessionPlanMode(
  ownerId: string,
  sessionId: string,
  args: string,
): Promise<boolean> {
  const current = await readPlanState(sessionId)
  const next = nextPlanMode(args, current.planMode)
  await db
    .update(holaSessions)
    .set({ planMode: next })
    .where(and(eq(holaSessions.id, sessionId), eq(holaSessions.ownerId, ownerId)))
  return next
}

/** 显式设置会话计划模式（供输入区 chip 退出使用）。 */
export async function setSessionPlanMode(
  ownerId: string,
  sessionId: string,
  enabled: boolean,
): Promise<SessionPlanState> {
  await ownedSession(ownerId, sessionId)
  await db
    .update(holaSessions)
    .set({ planMode: enabled })
    .where(and(eq(holaSessions.id, sessionId), eq(holaSessions.ownerId, ownerId)))
  return readPlanState(sessionId)
}

/** 保存助手回复为待审阅计划文档。 */
export async function saveSessionPlan(
  ownerId: string,
  sessionId: string,
  document: string,
): Promise<SessionPlanState> {
  await ownedSession(ownerId, sessionId)
  await db
    .update(holaSessions)
    .set({ planDocument: document, planStatus: 'pending' })
    .where(and(eq(holaSessions.id, sessionId), eq(holaSessions.ownerId, ownerId)))
  return readPlanState(sessionId)
}

/** 提交计划审阅决定；批准后自动退出计划模式。 */
export async function decideSessionPlan(
  ownerId: string,
  sessionId: string,
  decision: SessionPlanStatus,
): Promise<SessionPlanState> {
  await ownedSession(ownerId, sessionId)
  const current = await readPlanState(sessionId)
  if (current.planDocument === null || current.planDocument.trim() === '') {
    throw badRequest('当前没有可审阅的计划', 'PLAN_NOT_READY')
  }
  await db
    .update(holaSessions)
    .set({
      planStatus: decision,
      ...(decision === 'approved' ? { planMode: false } : {}),
    })
    .where(and(eq(holaSessions.id, sessionId), eq(holaSessions.ownerId, ownerId)))
  return readPlanState(sessionId)
}

/** 直接更新会话权限预设（供 `/permission <preset>` 命令同步产品状态）。 */
export async function setSessionPermissionPreset(
  ownerId: string,
  sessionId: string,
  preset: SessionPermissionPreset,
): Promise<void> {
  await db
    .update(holaSessions)
    .set({ permissionPreset: preset })
    .where(and(eq(holaSessions.id, sessionId), eq(holaSessions.ownerId, ownerId)))
}

export async function updateSession(ownerId: string, sessionId: string, input: UpdateInput) {
  const current = await ownedSession(ownerId, sessionId)
  await assertProjectRef(ownerId, input.projectId)
  if (input.agentIds !== undefined) {
    await assertAgentRefs(ownerId, input.agentIds)
  }

  const projectChanged = input.projectId !== undefined && input.projectId !== current.projectId
  const cloud = isCloudWorkspace()
  let nextWorkspaceDir =
    cloud && typeof input.workspaceDir === 'string' && input.workspaceDir !== current.workspaceDir
      ? await assertCloudWorkspaceDirectory(ownerId, input.workspaceDir)
      : input.workspaceDir
  // 切换工作区或显式清空目录时，目录跟随生效工作区；因此不能保留旧工作区目录。
  if (nextWorkspaceDir === null || (nextWorkspaceDir === undefined && projectChanged)) {
    const effectiveProjectId = input.projectId !== undefined ? input.projectId : current.projectId
    const projectPath = await projectWorkspacePath(ownerId, effectiveProjectId)
    nextWorkspaceDir = await defaultWorkspaceDir(
      ownerId,
      sessionId,
      cloud && projectPath !== null
        ? await assertCloudWorkspaceDirectory(ownerId, projectPath)
        : projectPath,
    )
  }

  // 只切换置顶不应改写 updatedAt，否则取消置顶会把旧会话顶到列表最前面。
  const onlyPinned = input.pinned !== undefined && Object.keys(input).length === 1

  // 只替换成员/附件的 PATCH 没有标量列可写；空 `.set({})` 会让 drizzle 抛错并变成 500。
  const sessionPatch = {
    ...(onlyPinned ? { updatedAt: current.updatedAt } : {}),
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
    ...(input.pinned !== undefined ? { pinned: input.pinned } : {}),
    ...(input.providerKind !== undefined ? { providerKind: input.providerKind } : {}),
    ...(input.model !== undefined ? { model: input.model } : {}),
    ...(input.reasoningEffort !== undefined ? { reasoningEffort: input.reasoningEffort } : {}),
    ...(input.contextWindow !== undefined ? { contextWindow: input.contextWindow } : {}),
    ...(input.maxOutput !== undefined ? { maxOutput: input.maxOutput } : {}),
    ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
    ...(nextWorkspaceDir !== undefined ? { workspaceDir: nextWorkspaceDir } : {}),
    ...(input.permissionPreset !== undefined ? { permissionPreset: input.permissionPreset } : {}),
  }

  await db.transaction(async (tx) => {
    if (Object.keys(sessionPatch).length > 0) {
      await tx
        .update(holaSessions)
        .set(sessionPatch)
        .where(and(eq(holaSessions.id, sessionId), eq(holaSessions.ownerId, ownerId)))
    }

    if (input.agentIds !== undefined) {
      await tx.delete(holaSessionAgents).where(eq(holaSessionAgents.sessionId, sessionId))
      await insertMembers(tx, sessionId, input.agentIds)
    }
    if (input.attachments !== undefined) {
      await tx.delete(holaSessionAttachments).where(eq(holaSessionAttachments.sessionId, sessionId))
      await insertAttachments(tx, sessionId, input.attachments)
    }
  })

  return getSession(ownerId, sessionId)
}

/**
 * 软删除一个或多个会话，并清理对应的托管工作区。
 * 他人的 id 会被静默忽略，批量删除不能借结果泄露资源是否存在。
 *
 * @param sessionIds 待删除会话 ID，可包含重复项
 * @returns 实际删除的会话 ID，供路由停止对应的聊天运行时
 */

export async function deleteSessions(
  ownerId: string,
  sessionIds: readonly string[],
): Promise<string[]> {
  const uniqueIds = [...new Set(sessionIds)]
  if (uniqueIds.length === 0) {
    return []
  }

  const rows = await db
    .select({ id: holaSessions.id, workspaceDir: holaSessions.workspaceDir })
    .from(holaSessions)
    .where(
      and(
        eq(holaSessions.ownerId, ownerId),
        inArray(holaSessions.id, uniqueIds),
        isNull(holaSessions.deletedAt),
      ),
    )
  if (rows.length === 0) {
    return []
  }

  const ids = rows.map((row) => row.id)
  await db
    .update(holaSessions)
    .set({ deletedAt: new Date() })
    .where(
      and(
        eq(holaSessions.ownerId, ownerId),
        inArray(holaSessions.id, ids),
        isNull(holaSessions.deletedAt),
      ),
    )

  await Promise.allSettled(
    rows.map((row) => removeSessionWorkspace(ownerId, row.id, row.workspaceDir)),
  )
  return ids
}

export async function deleteSession(ownerId: string, sessionId: string): Promise<string[]> {
  await ownedSession(ownerId, sessionId)
  return deleteSessions(ownerId, [sessionId])
}

export async function listEvents(ownerId: string, sessionId: string) {
  await ownedSession(ownerId, sessionId)

  return db
    .select()
    .from(holaSessionEvents)
    .where(eq(holaSessionEvents.sessionId, sessionId))
    .orderBy(asc(holaSessionEvents.seq))
}

export async function appendEvent(ownerId: string, sessionId: string, input: AppendInput) {
  return db.transaction(async (tx) => {
    await ownedSession(ownerId, sessionId)

    const [latest] = await tx
      .select({ seq: holaSessionEvents.seq })
      .from(holaSessionEvents)
      .where(eq(holaSessionEvents.sessionId, sessionId))
      .orderBy(desc(holaSessionEvents.seq))
      .limit(1)

    const seq = latest === undefined ? 0 : latest.seq + 1
    await tx.insert(holaSessionEvents).values({
      sessionId,
      seq,
      type: input.type,
      payload: input.payload,
    })

    const text = input.payload.text
    if (input.type === 'chat/user' && typeof text === 'string' && text.trim() !== '') {
      // 仅覆盖默认标题，用户手动改过的名字不受首条消息影响。
      await tx
        .update(holaSessions)
        .set({ title: deriveSessionTitle(text) })
        .where(
          and(
            eq(holaSessions.id, sessionId),
            eq(holaSessions.ownerId, ownerId),
            eq(holaSessions.title, DEFAULT_SESSION_TITLE),
          ),
        )
    }

    const [row] = await tx
      .select()
      .from(holaSessionEvents)
      .where(and(eq(holaSessionEvents.sessionId, sessionId), eq(holaSessionEvents.seq, seq)))
      .limit(1)

    return row
  })
}
