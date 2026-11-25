import type { FastifyInstance } from 'fastify'

import { parseInput } from '../../lib/validation.js'
import {
  AppendEventSchema,
  CreateSessionSchema,
  ListSessionsQuerySchema,
  UpdateSessionSchema,
} from './session.schemas.js'
import {
  appendEvent,
  createSession,
  deleteSession,
  getSession,
  listEvents,
  listSessions,
  updateSession,
} from './session.service.js'

function ownerIdOf(request: { auth?: { sub: string } }): string {
  const ownerId = request.auth?.sub
  if (ownerId === undefined) {
    throw new Error('authenticateUser must populate request.auth')
  }
  return ownerId
}

/** Session routes. Every handler uses the JWT subject as the owner filter. */
export async function sessionRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get('/', async (request) => {
    const query = parseInput(ListSessionsQuerySchema, request.query)
    return { sessions: await listSessions(ownerIdOf(request), query) }
  })

  app.post('/', async (request, reply) => {
    const input = parseInput(CreateSessionSchema, request.body)
    return reply.code(201).send({ session: await createSession(ownerIdOf(request), input) })
  })

  app.get('/:id', async (request) => {
    const { id } = request.params as { id: string }
    return { session: await getSession(ownerIdOf(request), id) }
  })

  app.patch('/:id', async (request) => {
    const { id } = request.params as { id: string }
    const input = parseInput(UpdateSessionSchema, request.body)
    return { session: await updateSession(ownerIdOf(request), id, input) }
  })

  app.delete('/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    await deleteSession(ownerIdOf(request), id)
    return reply.code(204).send()
  })

  app.get('/:id/events', async (request) => {
    const { id } = request.params as { id: string }
    return { events: await listEvents(ownerIdOf(request), id) }
  })

  app.post('/:id/events', async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = parseInput(AppendEventSchema, request.body)
    return reply.code(201).send({ event: await appendEvent(ownerIdOf(request), id, input) })
  })
}
