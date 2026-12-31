/**
 * @name hub.ts
 * @description Hola 消费 Hub 官方验证资产、安装与场景模版的接口类型。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export type HubAssetKind = 'agent' | 'skill' | 'mcp' | 'template'
export type HubSurface = 'cloud' | 'desktop' | 'both'
export type HubScene = 'dev' | 'work' | 'study' | 'fun'

export interface HubAssetItem {
  id: string
  kind: HubAssetKind
  name: string
  displayName: string
  description: string
  category: string
  tags: string[]
  version: string
  manifest: Record<string, unknown>
  sourceUrl: string | null
  checksum: string | null
  capabilities: string[]
  surface: HubSurface
  verificationLevel: 'official' | 'verified' | 'experimental'
  status: string
  installCount: number
  authorId: string
  publishedAt: string | null
  updatedAt: string
}

export interface HubInstallationItem {
  id: string
  assetId: string
  assetName: string | null
  displayName: string | null
  kind: string
  targetKind: string
  targetId: string
  installedVersion: string
  latestVersion: string | null
  updateAvailable: boolean
  syncedAt: string | null
}

export interface HubTemplateItem {
  id: string
  scene: HubScene
  name: string
  description: string
  prompt: string
  variables: string[]
  recommendedModel: string | null
  assetRefs: string[]
  permissionPreset: string | null
  source: 'builtin' | 'user' | 'hub'
  enabled: boolean
}

export interface HubTemplateStartResult {
  session: { id: string; title: string }
  prompt: string
  installed: string[]
}
