/**
 * @name assets.ts
 * @description 资产接口：技能、MCP 服务、智能体。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type {
  AgentDraft,
  AgentItem,
  AgentPatch,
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
  listSkills(): Promise<{ skills: SkillItem[] }> {
    return request<{ skills: SkillItem[] }>('/openbot/assets/skills', { method: 'GET' })
  },

  createSkill(input: SkillDraft): Promise<{ skill: SkillItem }> {
    return request<{ skill: SkillItem }>('/openbot/assets/skills', {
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

  updateMcpServer(id: string, patch: McpServerPatch): Promise<{ mcpServer: McpServerItem }> {
    return request<{ mcpServer: McpServerItem }>(
      `/openbot/assets/mcp-servers/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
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
