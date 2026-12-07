/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** 资产域（技能、MCP 服务、智能体）的 Request/Response 约束。 */

export interface SkillItem {
  readonly id: string
  readonly name: string
  readonly source: 'builtin' | 'local' | 'registry'
  readonly config: Record<string, unknown> | null
  readonly enabled: boolean
  readonly updatedAt: string
}

export interface SkillDraft {
  readonly name: string
  readonly source?: 'builtin' | 'local' | 'registry'
  readonly config?: Record<string, unknown>
  readonly enabled?: boolean
}

export interface SkillPatch {
  readonly name?: string
  readonly source?: 'builtin' | 'local' | 'registry'
  readonly config?: Record<string, unknown> | null
  readonly enabled?: boolean
}

export interface McpServerItem {
  readonly id: string
  readonly name: string
  readonly transport: 'stdio' | 'http' | 'sse'
  readonly config: Record<string, unknown> | null
  readonly enabled: boolean
  readonly updatedAt: string
}

export interface McpServerDraft {
  readonly name: string
  readonly transport: 'stdio' | 'http' | 'sse'
  readonly config?: Record<string, unknown>
  readonly enabled?: boolean
}

export interface McpServerPatch {
  readonly name?: string
  readonly transport?: 'stdio' | 'http' | 'sse'
  readonly config?: Record<string, unknown> | null
  readonly enabled?: boolean
}

export interface AgentItem {
  readonly id: string
  readonly name: string
  readonly description: string | null
  readonly config: Record<string, unknown> | null
  readonly enabled: boolean
  readonly updatedAt: string
}

export interface AgentDraft {
  readonly name: string
  readonly description?: string
  readonly config?: Record<string, unknown>
  readonly enabled?: boolean
}

export interface AgentPatch {
  readonly name?: string
  readonly description?: string | null
  readonly config?: Record<string, unknown> | null
  readonly enabled?: boolean
}
