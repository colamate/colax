/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

import { badRequest } from '../../../common/libs/app-error.js'
import { parseInput } from '../../../common/libs/validation.js'
import { getSession } from '../../widget/module/session/session.service.js'
import { SendChatMessageSchema } from './chat.schemas.js'
import {
  lastUserText,
  listChatMessages,
  stopChatRuntime,
  streamChat,
  type ChatFrame,
} from '../../widget/module/chat/chat.service.js'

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

  app.post('/sessions/:id/stop', async (request) => {
    const { id } = request.params as { id: string }
    // Ownership check runs first; another user's session is a 404.
    const session = await getSession(ownerIdOf(request), id)
    return { stopped: stopChatRuntime(session.id) }
  })

  app.get('/sessions/:id/messages', async (request) => {
    const { id } = request.params as { id: string }
    const session = await getSession(ownerIdOf(request), id)
    return { messages: await listChatMessages(ownerIdOf(request), session) }
  })

  app.post('/sessions/:id/messages', async (request, reply) => {
    const ownerId = ownerIdOf(request)
    const { id } = request.params as { id: string }
    const session = await getSession(ownerId, id)
    const input = parseInput(SendChatMessageSchema, request.body)
    await streamSse(request, reply, (emit) => streamChat(ownerId, session, input.text, emit))
  })

  app.post('/sessions/:id/regenerate', async (request, reply) => {
    const ownerId = ownerIdOf(request)
    const { id } = request.params as { id: string }
    const session = await getSession(ownerId, id)
    const text = await lastUserText(session.id)
    if (text === null) {
      throw badRequest('没有可重新生成的消息', 'CHAT_NOTHING_TO_REGENERATE')
    }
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
      message: caught instanceof Error ? caught.message : '会话失败',
    })
  } finally {
    if (!reply.raw.writableEnded) {
      reply.raw.end()
    }
  }
}
