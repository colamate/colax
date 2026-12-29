/**
 * @name assets.ts
 * @description 资产接口：技能、MCP 服务、智能体、导入/探测/同步与运行端能力。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type {
  AgentDraft,
  AgentItem,
  AgentPatch,
  AssetCapabilities,
  AssetImportSource,
  MarketMcpItem,
  MarketSkillItem,
  McpImportSource,
  McpServerDraft,
  McpServerItem,
  McpServerPatch,
  SkillDraft,
  SkillItem,
  SkillPatch,
} from '@widget/api/interface/assets'
import { request } from '@widget/api/lib/client'

/** 资产接口：技能、MCP 服务、智能体。 */
export const assetsApi = {
  capabilities(): Promise<{ capabilities: AssetCapabilities }> {
    return request<{ capabilities: AssetCapabilities }>('/openbot/assets/capabilities', {
      method: 'GET',
    })
  },

  searchMarketSkills(
    query: string,
    limit = 12,
  ): Promise<{ items: MarketSkillItem[]; query: string }> {
    const params = new URLSearchParams({ q: query, limit: String(limit) })
    return request<{ items: MarketSkillItem[]; query: string }>(
      `/openbot/assets/market/skills/search?${params.toString()}`,
      { method: 'GET' },
    )
  },

  importMarketSkill(id: string, enabled = true): Promise<{ skill: SkillItem }> {
    return request<{ skill: SkillItem }>('/openbot/assets/market/skills/import', {
      method: 'POST',
      body: JSON.stringify({ id, enabled }),
    })
  },

  searchMarketMcp(query: string, limit = 12): Promise<{ items: MarketMcpItem[]; query: string }> {
    const params = new URLSearchParams({ limit: String(limit) })
    if (query.trim() !== '') params.set('q', query.trim())
    return request<{ items: MarketMcpItem[]; query: string }>(
      `/openbot/assets/market/mcp/search?${params.toString()}`,
      { method: 'GET' },
    )
  },

  listSkills(): Promise<{ skills: SkillItem[] }> {
    return request<{ skills: SkillItem[] }>('/openbot/assets/skills', { method: 'GET' })
  },

  createSkill(input: SkillDraft): Promise<{ skill: SkillItem }> {
    return request<{ skill: SkillItem }>('/openbot/assets/skills', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  importSkill(input: {
    source: AssetImportSource
    enabled?: boolean
  }): Promise<{ skill: SkillItem }> {
    return request<{ skill: SkillItem }>('/openbot/assets/skills/import', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  updateSkill(id: string, patch: SkillPatch): Promise<{ skill: SkillItem }> {
    return request<{ skill: SkillItem }>(`/openbot/assets/skills/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  probeSkill(id: string): Promise<{ skill: SkillItem }> {
    return request<{ skill: SkillItem }>(`/openbot/assets/skills/${encodeURIComponent(id)}/probe`, {
      method: 'POST',
    })
  },

  syncSkill(id: string): Promise<{ skill: SkillItem }> {
    return request<{ skill: SkillItem }>(`/openbot/assets/skills/${encodeURIComponent(id)}/sync`, {
      method: 'POST',
    })
  },

  deleteSkill(id: string): Promise<void> {
    return request<void>(`/openbot/assets/skills/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },

  listMcpServers(): Promise<{ mcpServers: McpServerItem[] }> {
    return request<{ mcpServers: McpServerItem[] }>('/openbot/assets/mcp-servers', {
      method: 'GET',
    })
  },

  createMcpServer(input: McpServerDraft): Promise<{ mcpServer: McpServerItem }> {
    return request<{ mcpServer: McpServerItem }>('/openbot/assets/mcp-servers', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  importMcpServer(input: {
    source: McpImportSource
    enabled?: boolean
  }): Promise<{ mcpServer: McpServerItem }> {
    return request<{ mcpServer: McpServerItem }>('/openbot/assets/mcp-servers/import', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  updateMcpServer(id: string, patch: McpServerPatch): Promise<{ mcpServer: McpServerItem }> {
    return request<{ mcpServer: McpServerItem }>(
      `/openbot/assets/mcp-servers/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
    )
  },

  probeMcpServer(id: string): Promise<{ mcpServer: McpServerItem }> {
    return request<{ mcpServer: McpServerItem }>(
      `/openbot/assets/mcp-servers/${encodeURIComponent(id)}/probe`,
      { method: 'POST' },
    )
  },

  retryMcpServer(id: string): Promise<{ mcpServer: McpServerItem }> {
    return request<{ mcpServer: McpServerItem }>(
      `/openbot/assets/mcp-servers/${encodeURIComponent(id)}/retry`,
      { method: 'POST' },
    )
  },

  syncMcpServer(id: string): Promise<{ mcpServer: McpServerItem }> {
    return request<{ mcpServer: McpServerItem }>(
      `/openbot/assets/mcp-servers/${encodeURIComponent(id)}/sync`,
      { method: 'POST' },
    )
  },

  deleteMcpServer(id: string): Promise<void> {
    return request<void>(`/openbot/assets/mcp-servers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },

  listAgents(): Promise<{ agents: AgentItem[] }> {
    return request<{ agents: AgentItem[] }>('/openbot/assets/agents', { method: 'GET' })
  },

  createAgent(input: AgentDraft): Promise<{ agent: AgentItem }> {
    return request<{ agent: AgentItem }>('/openbot/assets/agents', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  updateAgent(id: string, patch: AgentPatch): Promise<{ agent: AgentItem }> {
    return request<{ agent: AgentItem }>(`/openbot/assets/agents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteAgent(id: string): Promise<void> {
    return request<void>(`/openbot/assets/agents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },
}
