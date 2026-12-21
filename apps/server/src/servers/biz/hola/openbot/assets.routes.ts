/**
 * @name assets.routes.ts
 * @description Asset library: Skills, MCP servers and Agents, all scoped to the JWT owner.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'

import { parseInput } from '../../../common/libs/validation.js'
import { API_ROUTES } from '../../router.js'
import { IdParamsSchema, ownerIdOf } from '../../../widgets/openbot/shared.js'
import {
  CreateAgentSchema,
  CreateMcpServerSchema,
  CreateSkillSchema,
  UpdateAgentSchema,
  UpdateMcpServerSchema,
  UpdateSkillSchema,
} from '../../../widgets/openbot/assets/assets.schemas.js'
import {
  createAgent,
  deleteAgent,
  listAgents,
  updateAgent,
} from '../../../widgets/openbot/assets/agent.service.js'
import {
  createMcpServer,
  deleteMcpServer,
  listMcpServers,
  updateMcpServer,
} from '../../../widgets/openbot/assets/mcp.service.js'
import {
  createSkill,
  deleteSkill,
  listSkills,
  updateSkill,
} from '../../../widgets/openbot/assets/skill.service.js'

/** Asset library: Skills, MCP servers and Agents, all scoped to the JWT owner. */
export async function assetRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get(API_ROUTES.assets.path.skills, async (request) => ({
    skills: await listSkills(ownerIdOf(request)),
  }))

  app.post(API_ROUTES.assets.path.skills, async (request, reply) => {
    const input = parseInput(CreateSkillSchema, request.body)
    return reply.code(201).send({ skill: await createSkill(ownerIdOf(request), input) })
  })

  app.patch(API_ROUTES.assets.path.skill, async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateSkillSchema, request.body)
    return { skill: await updateSkill(ownerIdOf(request), id, input) }
  })

  app.delete(API_ROUTES.assets.path.skill, async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    await deleteSkill(ownerIdOf(request), id)
    return reply.code(204).send()
  })

  app.get(API_ROUTES.assets.path.mcpServers, async (request) => ({
    mcpServers: await listMcpServers(ownerIdOf(request)),
  }))

  app.post(API_ROUTES.assets.path.mcpServers, async (request, reply) => {
    const input = parseInput(CreateMcpServerSchema, request.body)
    return reply.code(201).send({ mcpServer: await createMcpServer(ownerIdOf(request), input) })
  })

  app.patch(API_ROUTES.assets.path.mcpServer, async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateMcpServerSchema, request.body)
    return { mcpServer: await updateMcpServer(ownerIdOf(request), id, input) }
  })

  app.delete(API_ROUTES.assets.path.mcpServer, async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    await deleteMcpServer(ownerIdOf(request), id)
    return reply.code(204).send()
  })

  app.get(API_ROUTES.assets.path.agents, async (request) => ({
    agents: await listAgents(ownerIdOf(request)),
  }))

  app.post(API_ROUTES.assets.path.agents, async (request, reply) => {
    const input = parseInput(CreateAgentSchema, request.body)
    return reply.code(201).send({ agent: await createAgent(ownerIdOf(request), input) })
  })

  app.patch(API_ROUTES.assets.path.agent, async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateAgentSchema, request.body)
    return { agent: await updateAgent(ownerIdOf(request), id, input) }
  })

  app.delete(API_ROUTES.assets.path.agent, async (request, reply) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    await deleteAgent(ownerIdOf(request), id)
    return reply.code(204).send()
  })
}
