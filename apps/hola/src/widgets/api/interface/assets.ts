/**
 * @name assets.ts
 * @description 资产域（技能、MCP 服务、智能体）的 Request/Response 约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 资产域（技能、MCP 服务、智能体）的 Request/Response 约束。 */

export type SkillStatus =
  'installing' | 'verifying' | 'installed' | 'failed' | 'disabled' | 'update_available'

export type McpStatus =
  | 'installing'
  | 'probing'
  | 'connected'
  | 'needs_auth'
  | 'waiting_credentials'
  | 'reconnecting'
  | 'failed'
  | 'disabled'
  | 'cleanup_failed'

export interface SkillFileItem {
  readonly path: string
  readonly content: string
}

export interface SkillManifestItem {
  readonly format: 'hola-skill/v1'
  readonly name: string
  readonly description: string
  readonly version: string
  readonly content: string
  readonly files: readonly SkillFileItem[]
  readonly invocation?: { readonly modelInvocable: boolean; readonly userInvocable: boolean }
  readonly metadata?: Record<string, unknown>
}

export interface SkillItem {
  readonly id: string
  readonly name: string
  readonly source: 'builtin' | 'local' | 'registry'
  readonly config: Record<string, unknown> | null
  readonly enabled: boolean
  readonly description: string
  readonly version: string
  readonly sourceUrl: string | null
  readonly checksum: string | null
  readonly manifest: SkillManifestItem | null
  readonly status: SkillStatus
  readonly statusMessage: string | null
  readonly runtimeCapabilities: string[] | null
  readonly installedAt: string | null
  readonly syncedAt: string | null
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
  readonly manifest?: unknown
}

export type AssetImportSource =
  | { readonly kind: 'inline'; readonly content?: string; readonly manifest?: unknown }
  | { readonly kind: 'url'; readonly url: string }

export type McpImportSource =
  | { readonly kind: 'inline'; readonly manifest: unknown }
  | { readonly kind: 'url'; readonly url: string }

export interface McpServerToolsCacheItem {
  readonly name: string
  readonly description?: string
}

export interface McpServerItem {
  readonly id: string
  readonly name: string
  readonly serverName: string | null
  readonly transport: 'stdio' | 'streamable-http'
  readonly config: Record<string, unknown> | null
  readonly enabled: boolean
  readonly description: string
  readonly version: string
  readonly sourceUrl: string | null
  readonly checksum: string | null
  readonly manifest: Record<string, unknown> | null
  readonly hasSecrets: boolean
  readonly secretKeys: readonly string[]
  readonly status: McpStatus
  readonly statusMessage: string | null
  readonly toolCount: number
  readonly toolsCache: readonly McpServerToolsCacheItem[] | null
  readonly lastProbeAt: string | null
  readonly runtimeCapabilities: string[] | null
  readonly installedAt: string | null
  readonly syncedAt: string | null
  readonly updatedAt: string
}

export interface McpServerDraft {
  readonly name: string
  readonly transport: 'stdio' | 'streamable-http'
  readonly config?: Record<string, unknown>
  readonly enabled?: boolean
}

export interface McpServerPatch {
  readonly name?: string
  readonly transport?: 'stdio' | 'streamable-http'
  readonly config?: Record<string, unknown> | null
  readonly enabled?: boolean
  readonly serverName?: string
  readonly description?: string
  readonly version?: string
  readonly manifest?: unknown
  readonly secrets?: {
    readonly env?: Record<string, string>
    readonly headers?: Record<string, string>
  }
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

export interface AssetCapabilities {
  readonly surface: 'local' | 'cloud'
  readonly transports: readonly ('stdio' | 'streamable-http')[]
  readonly importModes: readonly ('inline' | 'url')[]
  readonly supportsSkillFiles: boolean
  readonly supportsSkillScripts: boolean
  readonly supportsOAuth: boolean
  readonly maxSkillBytes: number
  readonly maxSkillFiles: number
  readonly maxImportBytes: number
}

export interface MarketSkillItem {
  readonly id: string
  readonly source: string
  readonly skillId: string
  readonly name: string
  readonly installs: number
  readonly url: string
}

export interface MarketMcpItem {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly version: string
  readonly serverName: string
  readonly transports: readonly string[]
  readonly installable: boolean
  readonly unsupportedReason: string | null
  readonly requiresConfig: boolean
  readonly requiredConfigKeys: readonly string[]
  readonly configHints: readonly string[]
  readonly manifest: Record<string, unknown> | null
  readonly repositoryUrl: string | null
  readonly websiteUrl: string | null
  readonly url: string
}
