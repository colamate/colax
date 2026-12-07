/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { FastifyInstance } from 'fastify'

import { parseInput } from '../../../common/libs/validation.js'
import { IdParamsSchema, ownerIdOf } from '../../widget/module/openbot/shared.js'
import {
  CreateAgentSchema,
  CreateMcpServerSchema,
  CreateSkillSchema,
  UpdateAgentSchema,
  UpdateMcpServerSchema,
  UpdateSkillSchema,
} from '../../widget/module/openbot/assets/assets.schemas.js'
import {
  createAgent,
  deleteAgent,
  listAgents,
  updateAgent,
} from '../../widget/module/openbot/assets/agent.service.js'
import {
  createMcpServer,
  deleteMcpServer,
  listMcpServers,
  updateMcpServer,
} from '../../widget/module/openbot/assets/mcp.service.js'
import {
  createSkill,
  deleteSkill,
  listSkills,
  updateSkill,
} from '../../widget/module/openbot/assets/skill.service.js'

/** Asset library: Skills, MCP servers and Agents, all scoped to the JWT owner. */
export async function assetRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get('/skills', async (request) => ({ skills: await listSkills(ownerIdOf(request)) }))

  app.post('/skills', async (request, reply) => {
    const input = parseInput(CreateSkillSchema, request.body)
    return reply.code(201).send({ skill: await createSkill(ownerIdOf(request), input) })
  })

  app.patch('/skills/:id', async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateSkillSchema, request.body)
    return { skill: await updateSkill(ownerIdOf(request), id, input) }
  })

  app.delete('/skills/:id', async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    await deleteSkill(ownerIdOf(request), id)
    return reply.code(204).send()
  })

  app.get('/mcp-servers', async (request) => ({
    mcpServers: await listMcpServers(ownerIdOf(request)),
  }))

  app.post('/mcp-servers', async (request, reply) => {
    const input = parseInput(CreateMcpServerSchema, request.body)
    return reply.code(201).send({ mcpServer: await createMcpServer(ownerIdOf(request), input) })
  })

  app.patch('/mcp-servers/:id', async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateMcpServerSchema, request.body)
    return { mcpServer: await updateMcpServer(ownerIdOf(request), id, input) }
  })

  app.delete('/mcp-servers/:id', async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    await deleteMcpServer(ownerIdOf(request), id)
    return reply.code(204).send()
  })

  app.get('/agents', async (request) => ({ agents: await listAgents(ownerIdOf(request)) }))

  app.post('/agents', async (request, reply) => {
    const input = parseInput(CreateAgentSchema, request.body)
    return reply.code(201).send({ agent: await createAgent(ownerIdOf(request), input) })
  })

  app.patch('/agents/:id', async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateAgentSchema, request.body)
    return { agent: await updateAgent(ownerIdOf(request), id, input) }
  })

  app.delete('/agents/:id', async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    await deleteAgent(ownerIdOf(request), id)
    return reply.code(204).send()
  })
}
