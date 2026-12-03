/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { FastifyInstance } from 'fastify'

import { parseInput } from '../../lib/validation.js'
import { getSession } from '../session/session.service.js'
import { SendChatMessageSchema } from './chat.schemas.js'
import { listChatMessages, streamChat, type ChatFrame } from './chat.service.js'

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
      await streamChat(ownerId, session, input.text, emit)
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
  })
}
