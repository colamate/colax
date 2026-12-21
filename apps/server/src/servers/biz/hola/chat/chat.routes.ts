/**
 * @name chat.routes.ts
 * @description 未配置任何可用模型时在进入 SSE 前拦住请求，避免把 DSH 的英文底层错误透给用户。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'

import { AppError, badRequest, notFound } from '../../../common/libs/app-error.js'
import { env } from '../../../common/libs/env.js'
import { parseInput } from '../../../common/libs/validation.js'
import { API_ROUTES } from '../../router.js'
import { getSession } from '../../../widgets/session/session.service.js'
import { resolveChatProvider } from '../../../widgets/openbot/providers/providers.service.js'
import { friendlyChatError } from '../../../widgets/chat/chat-errors.js'
import { liveActivity } from '../../../widgets/chat/chat-live.js'
import { listChatCommands } from '../../../widgets/chat/chat.commands.js'
import { listPendingApprovals, resolveApproval } from '../../../widgets/chat/chat.approvals.js'
import {
  answerQuestion,
  holdQuestion,
  listPendingQuestions,
} from '../../../widgets/chat/chat.questions.js'
import { FeedbackSchema, SendChatMessageSchema } from './chat.schemas.js'
import { createFeedback, listFeedback } from '../../../widgets/chat/chat.feedback.js'
import { listSessionSubagents } from '../../../widgets/chat/chat.subagents.js'
import { listSessionJobs } from '../../../widgets/chat/chat.jobs.js'
import {
  lastUserText,
  listChatMessages,
  stopChatRuntime,
  streamChat,
  type ChatFrame,
} from '../../../widgets/chat/chat.service.js'

/**
 * 未配置任何可用模型时在进入 SSE 前拦住请求，避免把 DSH 的英文底层错误透给用户。
 * 允许两种来源：账号内启用的供应商（已存密钥或可解析的环境密钥），或部署级环境密钥；
 * 仅当部署明确指向本地 mock 时，才把无密钥的本地路由视为体验模型。
 */
async function assertChatConfigured(
  ownerId: string,
  session: { providerKind: string | null },
): Promise<void> {
  const configured = await resolveChatProvider(
    ownerId,
    session.providerKind === null
      ? undefined
      : (session.providerKind as 'openai' | 'anthropic' | 'deepseek' | 'custom'),
  ).catch(() => undefined)
  if (configured !== undefined) {
    const envKey =
      configured.provider.apiKeyEnv === null
        ? undefined
        : process.env[configured.provider.apiKeyEnv]
    if (configured.apiKey !== '' || (envKey !== undefined && envKey !== '')) {
      return
    }
  }
  const deploymentKey = process.env[env.OPENBOT_CHAT_API_KEY_ENV] ?? ''
  const localMock =
    /^(?:https?:\/\/)?(?:127\.0\.0\.1|localhost)[:/]/i.test(env.OPENBOT_CHAT_BASE_URL) &&
    /mock/i.test(env.OPENBOT_CHAT_PROVIDER)
  if (deploymentKey !== '' || localMock) {
    return
  }
  throw badRequest('尚未配置可用的模型，请先在设置中配置供应商与密钥', 'CHAT_MODEL_UNCONFIGURED')
}

const ChatMessagesQuerySchema = z.object({
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
})

const ApprovalDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
})

const QuestionAnswerSchema = z.object({
  questionId: z.string().min(1),
  selected: z.array(z.string()).default([]),
  text: z.string().max(5000).optional(),
  skipped: z.boolean().optional(),
})

const QuestionAnswersSchema = z.object({
  answers: z.array(QuestionAnswerSchema).min(1).max(20),
})

function ownerIdOf(request: { auth?: { sub: string } }): string {
  const ownerId = request.auth?.sub
  if (ownerId === undefined) {
    throw new Error('authenticateUser must populate request.auth')
  }
  return ownerId
}

/**
 * Hola-native conversation endpoints. The SSE response is intentionally a POST
 * so the browser can send the message and read the stream in one request
 * without an EventSource (which cannot carry the bearer token).
 */
export async function chatRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get(API_ROUTES.chat.path.commands, async () => ({ commands: listChatCommands() }))

  app.get(API_ROUTES.chat.path.sessionJobs, async (request) => {
    const { id } = request.params as { id: string }
    const session = await getSession(ownerIdOf(request), id)
    return { jobs: await listSessionJobs(session.id) }
  })

  app.get(API_ROUTES.chat.path.sessionSubagents, async (request) => {
    const { id } = request.params as { id: string }
    const session = await getSession(ownerIdOf(request), id)
    return { subagents: await listSessionSubagents(session.id) }
  })

  app.get(API_ROUTES.chat.path.sessionFeedback, async (request) => {
    const { id } = request.params as { id: string }
    const session = await getSession(ownerIdOf(request), id)
    return { feedback: await listFeedback(session.id) }
  })

  app.post(API_ROUTES.chat.path.sessionFeedback, async (request, reply) => {
    const ownerId = ownerIdOf(request)
    const { id } = request.params as { id: string }
    const session = await getSession(ownerId, id)
    const input = parseInput(FeedbackSchema, request.body)
    return reply.code(201).send({
      feedback: await createFeedback(ownerId, session.id, input),
    })
  })

  app.get(API_ROUTES.chat.path.sessionApprovals, async (request) => {
    const { id } = request.params as { id: string }
    const session = await getSession(ownerIdOf(request), id)
    return { approvals: listPendingApprovals(session.id) }
  })

  app.post(API_ROUTES.chat.path.sessionApproval, async (request) => {
    const ownerId = ownerIdOf(request)
    const { id, approvalId } = request.params as { id: string; approvalId: string }
    const session = await getSession(ownerId, id)
    const input = parseInput(ApprovalDecisionSchema, request.body)
    if (!resolveApproval(session.id, approvalId, input.decision)) {
      throw notFound('审批不存在或已处理', 'CHAT_APPROVAL_NOT_FOUND')
    }
    return { resolved: true, decision: input.decision }
  })

  app.get(API_ROUTES.chat.path.sessionQuestions, async (request) => {
    const { id } = request.params as { id: string }
    const session = await getSession(ownerIdOf(request), id)
    return { questions: listPendingQuestions(session.id) }
  })

  app.post(API_ROUTES.chat.path.sessionQuestion, async (request) => {
    const ownerId = ownerIdOf(request)
    const { id, questionId } = request.params as { id: string; questionId: string }
    const session = await getSession(ownerId, id)
    const input = parseInput(QuestionAnswersSchema, request.body)
    const result = answerQuestion(session.id, questionId, input.answers)
    if (result === null) {
      throw notFound('提问不存在或已处理', 'CHAT_QUESTION_NOT_FOUND')
    }
    return { resolved: true, expired: result.expired }
  })

  app.post(API_ROUTES.chat.path.sessionQuestionHold, async (request) => {
    const ownerId = ownerIdOf(request)
    const { id, questionId } = request.params as { id: string; questionId: string }
    const session = await getSession(ownerId, id)
    const question = holdQuestion(session.id, questionId)
    if (question === null) {
      throw notFound('提问不存在或已过期', 'CHAT_QUESTION_NOT_FOUND')
    }
    return { question }
  })

  app.post(API_ROUTES.chat.path.sessionStop, async (request) => {
    const { id } = request.params as { id: string }
    // Ownership check runs first; another user's session is a 404.
    const session = await getSession(ownerIdOf(request), id)
    return { stopped: stopChatRuntime(session.id) }
  })

  app.get(API_ROUTES.chat.path.sessionMessages, async (request) => {
    const { id } = request.params as { id: string }
    const query = parseInput(ChatMessagesQuerySchema, request.query)
    const session = await getSession(ownerIdOf(request), id)
    return listChatMessages(ownerIdOf(request), session, query)
  })

  /**
   * 运行中会话的实时进度：切换会话或刷新后 SSE 已断开，
   * 前端据此继续展示思考/正文/工具增量，而不是只看到一个静止轮次。
   */
  app.get(API_ROUTES.chat.path.sessionLive, async (request) => {
    const { id } = request.params as { id: string }
    const session = await getSession(ownerIdOf(request), id)
    return { live: liveActivity(session.id) }
  })

  app.post(API_ROUTES.chat.path.sessionMessages, async (request, reply) => {
    const ownerId = ownerIdOf(request)
    const { id } = request.params as { id: string }
    const session = await getSession(ownerId, id)
    const input = parseInput(SendChatMessageSchema, request.body)
    await assertChatConfigured(ownerId, session)
    const options = input.attachments === undefined ? {} : { attachments: input.attachments }
    await streamSse(request, reply, (emit) =>
      streamChat(ownerId, session, input.text, emit, options),
    )
  })

  app.post(API_ROUTES.chat.path.sessionRegenerate, async (request, reply) => {
    const ownerId = ownerIdOf(request)
    const { id } = request.params as { id: string }
    const session = await getSession(ownerId, id)
    const text = await lastUserText(session.id)
    if (text === null) {
      throw badRequest('没有可重新生成的消息', 'CHAT_NOTHING_TO_REGENERATE')
    }
    await assertChatConfigured(ownerId, session)
    await streamSse(request, reply, (emit) =>
      streamChat(ownerId, session, text, emit, { appendUser: false }),
    )
  })
}

async function streamSse(
  request: FastifyRequest,
  reply: FastifyReply,
  run: (emit: (frame: ChatFrame) => void) => Promise<void>,
): Promise<void> {
  reply.hijack()
  const origin = request.headers.origin
  reply.raw.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
    // Hijacking skips @fastify/cors, so repeat the CORS contract here.
    ...(origin === undefined
      ? {}
      : {
          'access-control-allow-origin': origin,
          'access-control-allow-credentials': 'true',
          vary: 'Origin',
        }),
  })
  reply.raw.flushHeaders()

  let closed = false
  reply.raw.on('close', () => {
    closed = true
  })
  const emit = (frame: ChatFrame): void => {
    if (closed || reply.raw.writableEnded) {
      return
    }
    reply.raw.write(`data: ${JSON.stringify(frame)}\n\n`)
  }

  try {
    await run(emit)
  } catch (caught) {
    emit({
      type: 'error',
      ...(caught instanceof AppError
        ? { code: caught.code, message: caught.message }
        : friendlyChatError(caught instanceof Error ? caught.message : '会话失败')),
    })
  } finally {
    if (!reply.raw.writableEnded) {
      reply.raw.end()
    }
  }
}
