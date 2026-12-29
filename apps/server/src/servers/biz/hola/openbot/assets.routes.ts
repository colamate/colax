/**
 * @name assets.routes.ts
 * @description Asset library: Skills, MCP servers and Agents, all scoped to the JWT owner.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { FastifyInstance } from 'fastify'

import { parseInput } from '@common/libs/validation.js'
import { API_ROUTES } from '@biz/router.js'
import { IdParamsSchema, ownerIdOf } from '@widget/openbot/shared.js'
import {
  CreateAgentSchema,
  CreateMcpServerSchema,
  CreateSkillSchema,
  ImportMcpServerSchema,
  ImportSkillSchema,
  MarketMcpSearchQuerySchema,
  MarketSkillImportSchema,
  MarketSkillSearchQuerySchema,
  UpdateAgentSchema,
  UpdateMcpServerSchema,
  UpdateSkillSchema,
} from '@widget/openbot/assets/assets.schemas.js'
import {
  createAgent,
  deleteAgent,
  listAgents,
  updateAgent,
} from '@widget/openbot/assets/agent.service.js'
import { assetCapabilities } from '@widget/openbot/assets/asset.runtime.js'
import { searchMarketMcp } from '@widget/openbot/assets/market.mcp.js'
import { importMarketSkill, searchMarketSkills } from '@widget/openbot/assets/market.skills.js'
import {
  createMcpServer,
  deleteMcpServer,
  importMcpServer,
  listMcpServers,
  probeMcpServer,
  retryMcpServer,
  syncMcpServer,
  updateMcpServer,
} from '@widget/openbot/assets/mcp.service.js'
import {
  createSkill,
  deleteSkill,
  importSkill,
  listSkills,
  probeSkill,
  syncSkill,
  updateSkill,
} from '@widget/openbot/assets/skill.service.js'

/** Asset library: Skills, MCP servers and Agents, all scoped to the JWT owner. */
export async function assetRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticateUser)

  app.get(API_ROUTES.assets.path.capabilities, async () => ({
    capabilities: assetCapabilities(),
  }))

  app.get(API_ROUTES.assets.path.marketSkillsSearch, async (request) => {
    const query = parseInput(MarketSkillSearchQuerySchema, request.query)
    return { items: await searchMarketSkills(query.q, query.limit), query: query.q }
  })

  app.post(API_ROUTES.assets.path.marketSkillImport, async (request, reply) => {
    const input = parseInput(MarketSkillImportSchema, request.body)
    return reply.code(201).send({ skill: await importMarketSkill(ownerIdOf(request), input) })
  })

  app.get(API_ROUTES.assets.path.marketMcpSearch, async (request) => {
    const query = parseInput(MarketMcpSearchQuerySchema, request.query)
    const term = query.q ?? ''
    return { items: await searchMarketMcp(term, query.limit), query: term }
  })

  app.get(API_ROUTES.assets.path.skills, async (request) => ({
    skills: await listSkills(ownerIdOf(request)),
  }))

  app.post(API_ROUTES.assets.path.skills, async (request, reply) => {
    const input = parseInput(CreateSkillSchema, request.body)
    return reply.code(201).send({ skill: await createSkill(ownerIdOf(request), input) })
  })

  app.post(API_ROUTES.assets.path.skillImport, async (request, reply) => {
    const input = parseInput(ImportSkillSchema, request.body)
    return reply.code(201).send({ skill: await importSkill(ownerIdOf(request), input) })
  })

  app.patch(API_ROUTES.assets.path.skill, async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateSkillSchema, request.body)
    return { skill: await updateSkill(ownerIdOf(request), id, input) }
  })

  app.post(API_ROUTES.assets.path.skillProbe, async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    return { skill: await probeSkill(ownerIdOf(request), id) }
  })

  app.post(API_ROUTES.assets.path.skillSync, async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    return { skill: await syncSkill(ownerIdOf(request), id) }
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

  app.post(API_ROUTES.assets.path.mcpServerImport, async (request, reply) => {
    const input = parseInput(ImportMcpServerSchema, request.body)
    return reply.code(201).send({ mcpServer: await importMcpServer(ownerIdOf(request), input) })
  })

  app.patch(API_ROUTES.assets.path.mcpServer, async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    const input = parseInput(UpdateMcpServerSchema, request.body)
    return { mcpServer: await updateMcpServer(ownerIdOf(request), id, input) }
  })

  app.post(API_ROUTES.assets.path.mcpServerProbe, async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    return { mcpServer: await probeMcpServer(ownerIdOf(request), id) }
  })

  app.post(API_ROUTES.assets.path.mcpServerRetry, async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    return { mcpServer: await retryMcpServer(ownerIdOf(request), id) }
  })

  app.post(API_ROUTES.assets.path.mcpServerSync, async (request) => {
    const { id } = parseInput(IdParamsSchema, request.params)
    return { mcpServer: await syncMcpServer(ownerIdOf(request), id) }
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
