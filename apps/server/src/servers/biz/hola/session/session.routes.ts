/**
 * @name session.routes.ts
 * @description 会话路由；所有处理器都以 JWT `sub` 作为 owner 过滤条件。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

import { parseInput } from '../../../common/libs/validation.js'
import { API_ROUTES } from '../../router.js'
import {
  listWorkspace,
  readWorkspaceFile,
  readWorkspaceRaw,
  searchWorkspace,
} from '../../../widgets/workspace/workspace-files.service.js'
import { runWorkspaceTerminal } from '../../../widgets/workspace/workspace-terminal.service.js'
import { stopChatSessions } from '../../../widgets/chat/chat.service.js'
import { decorateSessionRuntime } from '../../../widgets/chat/chat-status.js'
import {
  AppendEventSchema,
  BatchDeleteSessionsSchema,
  BranchSessionSchema,
  CreateSessionSchema,
  GoalStatusSchema,
  ListSessionsQuerySchema,
  PlanDecisionSchema,
  PlanModeSchema,
  SessionExportQuerySchema,
  SetGoalSchema,
  UpdateSessionSchema,
  UploadSessionFileSchema,
} from '../../../widgets/session/session.schemas.js'
import { readSessionFile, saveSessionFile } from '../../../widgets/session/session.files.js'
import { forkSession } from '../../../widgets/session/session.fork.js'
import { branchSession } from '../../../widgets/session/session.branch.js'
import { exportSession } from '../../../widgets/chat/chat.export.js'
import {
  clearSessionGoal,
  setSessionGoal,
  setSessionGoalStatus,
} from '../../../widgets/session/session.goal.js'
import {
  appendEvent,
  createSession,
  decideSessionPlan,
  deleteSession,
  deleteSessions,
  getSession,
  listEvents,
  listSessions,
  searchSessions,
  setSessionPlanMode,
  updateSession,
} from '../../../widgets/session/session.service.js'

function ownerIdOf(request: { auth?: { sub: string } }): string {
  const ownerId = request.auth?.sub
  if (ownerId === undefined) {
    throw new Error('authenticateUser must populate request.auth')
  }
  return ownerId
}

const WorkspaceQuerySchema = z.object({
  path: z.string().max(4096).optional(),
})

const WorkspaceFileQuerySchema = z.object({
  path: z.string().min(1).max(4096),
})

const WorkspaceSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(200),
})

const SessionSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(200),
  limit: z.coerce.number().int().min(1).max(50).optional(),
})

const WorkspaceTerminalSchema = z.object({
  command: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .refine((value) => !value.includes('\0'), { message: 'Command contains invalid bytes' }),
  cwd: z.string().max(4096).optional(),
  timeoutMs: z.number().int().min(100).max(15_000).optional(),
})

/** 会话路由；所有处理器都以 JWT `sub` 作为 owner 过滤条件。 */
export async function sessionRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get(API_ROUTES.sessions.path.root, async (request) => {
    const query = parseInput(ListSessionsQuerySchema, request.query)
    const sessions = await listSessions(ownerIdOf(request), query)
    return { sessions: await decorateSessionRuntime(sessions) }
  })

  app.get(API_ROUTES.sessions.path.search, async (request) => {
    const query = parseInput(SessionSearchQuerySchema, request.query)
    const sessions = await searchSessions(ownerIdOf(request), query.q, query.limit)
    return { sessions: await decorateSessionRuntime(sessions) }
  })

  app.post(API_ROUTES.sessions.path.root, async (request, reply) => {
    const input = parseInput(CreateSessionSchema, request.body)
    return reply.code(201).send({ session: await createSession(ownerIdOf(request), input) })
  })

  app.get(API_ROUTES.sessions.path.byId, async (request) => {
    const { id } = request.params as { id: string }
    const session = await getSession(ownerIdOf(request), id)
    const [decorated] = await decorateSessionRuntime([session])
    return { session: decorated ?? session }
  })

  app.post(API_ROUTES.sessions.path.fork, async (request, reply) => {
    const { id } = request.params as { id: string }
    const session = await forkSession(ownerIdOf(request), id)
    return reply.code(201).send({ session })
  })

  app.post(API_ROUTES.sessions.path.branch, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = parseInput(BranchSessionSchema, request.body)
    const session = await branchSession(ownerIdOf(request), id, input.beforeEventId)
    return reply.code(201).send({ session })
  })

  app.patch(API_ROUTES.sessions.path.byId, async (request) => {
    const { id } = request.params as { id: string }
    const input = parseInput(UpdateSessionSchema, request.body)
    return { session: await updateSession(ownerIdOf(request), id, input) }
  })

  app.post(API_ROUTES.sessions.path.batchDelete, async (request) => {
    const input = parseInput(BatchDeleteSessionsSchema, request.body)
    const deleted = await deleteSessions(ownerIdOf(request), input.ids)
    stopChatSessions(deleted)
    return { deleted: deleted.length, ids: deleted }
  })

  app.delete(API_ROUTES.sessions.path.byId, async (request, reply) => {
    const { id } = request.params as { id: string }
    const deleted = await deleteSession(ownerIdOf(request), id)
    stopChatSessions(deleted)
    return reply.code(204).send()
  })

  app.get(API_ROUTES.sessions.path.workspace, async (request) => {
    const { id } = request.params as { id: string }
    const query = parseInput(WorkspaceQuerySchema, request.query)
    const session = await getSession(ownerIdOf(request), id)
    return listWorkspace(session, query.path)
  })

  app.get(API_ROUTES.sessions.path.workspaceSearch, async (request) => {
    const { id } = request.params as { id: string }
    const query = parseInput(WorkspaceSearchQuerySchema, request.query)
    const session = await getSession(ownerIdOf(request), id)
    return searchWorkspace(session, query.q)
  })

  app.get(API_ROUTES.sessions.path.workspaceRaw, async (request, reply) => {
    const { id } = request.params as { id: string }
    const query = parseInput(WorkspaceFileQuerySchema, request.query)
    const session = await getSession(ownerIdOf(request), id)
    const file = await readWorkspaceRaw(session, query.path)
    return reply
      .header('content-type', file.mimeType)
      .header('content-length', String(file.size))
      .header('cache-control', 'private, max-age=60')
      .send(file.buffer)
  })

  app.get(API_ROUTES.sessions.path.workspaceFile, async (request) => {
    const { id } = request.params as { id: string }
    const query = parseInput(WorkspaceFileQuerySchema, request.query)
    const session = await getSession(ownerIdOf(request), id)
    return readWorkspaceFile(session, query.path)
  })

  app.post(API_ROUTES.sessions.path.workspaceTerminal, async (request) => {
    const { id } = request.params as { id: string }
    const input = parseInput(WorkspaceTerminalSchema, request.body)
    const session = await getSession(ownerIdOf(request), id)
    return runWorkspaceTerminal(session, input)
  })

  app.post(
    API_ROUTES.sessions.path.files,
    { bodyLimit: 8 * 1024 * 1024 },
    async (request, reply) => {
      const ownerId = ownerIdOf(request)
      const { id } = request.params as { id: string }
      const session = await getSession(ownerId, id)
      const input = parseInput(UploadSessionFileSchema, request.body)
      const file = await saveSessionFile(session.id, {
        name: input.name,
        mimeType: input.mimeType ?? 'application/octet-stream',
        dataBase64: input.dataBase64,
      })
      return reply.code(201).send({ file })
    },
  )

  app.get(API_ROUTES.sessions.path.fileContent, async (request, reply) => {
    const ownerId = ownerIdOf(request)
    const { id, fileId } = request.params as { id: string; fileId: string }
    const session = await getSession(ownerId, id)
    const file = await readSessionFile(session.id, fileId)
    return reply
      .header('content-type', file.mimeType)
      .header('content-length', String(file.size))
      .header('cache-control', 'private, max-age=3600')
      .send(file.buffer)
  })

  app.put(API_ROUTES.sessions.path.goal, async (request) => {
    const ownerId = ownerIdOf(request)
    const { id } = request.params as { id: string }
    const session = await getSession(ownerId, id)
    const input = parseInput(SetGoalSchema, request.body)
    return { goal: await setSessionGoal(ownerId, session.id, input.text) }
  })

  app.post(API_ROUTES.sessions.path.goalStatus, async (request) => {
    const ownerId = ownerIdOf(request)
    const { id } = request.params as { id: string }
    const session = await getSession(ownerId, id)
    const input = parseInput(GoalStatusSchema, request.body)
    return { goal: await setSessionGoalStatus(ownerId, session.id, input.status) }
  })

  app.delete(API_ROUTES.sessions.path.goal, async (request) => {
    const ownerId = ownerIdOf(request)
    const { id } = request.params as { id: string }
    const session = await getSession(ownerId, id)
    return { goal: await clearSessionGoal(ownerId, session.id) }
  })

  app.post(API_ROUTES.sessions.path.planMode, async (request) => {
    const { id } = request.params as { id: string }
    const input = parseInput(PlanModeSchema, request.body)
    return { plan: await setSessionPlanMode(ownerIdOf(request), id, input.enabled) }
  })

  app.post(API_ROUTES.sessions.path.planDecision, async (request) => {
    const { id } = request.params as { id: string }
    const input = parseInput(PlanDecisionSchema, request.body)
    return { plan: await decideSessionPlan(ownerIdOf(request), id, input.decision) }
  })

  app.get(API_ROUTES.sessions.path.export, async (request, reply) => {
    const ownerId = ownerIdOf(request)
    const { id } = request.params as { id: string }
    const query = parseInput(SessionExportQuerySchema, request.query)
    const result = await exportSession(ownerId, id, query.format ?? 'markdown')
    return reply
      .header('content-type', result.mimeType)
      .header(
        'content-disposition',
        `attachment; filename="${result.asciiFilename}"; filename*=UTF-8''${encodeURIComponent(result.filename)}`,
      )
      .send(result.content)
  })

  app.get(API_ROUTES.sessions.path.events, async (request) => {
    const { id } = request.params as { id: string }
    return { events: await listEvents(ownerIdOf(request), id) }
  })

  app.post(API_ROUTES.sessions.path.events, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = parseInput(AppendEventSchema, request.body)
    return reply.code(201).send({ event: await appendEvent(ownerIdOf(request), id, input) })
  })
}
