/**
 * @name hub.ts
 * @description Hola 消费 Hub 官方验证资产与场景模版的接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { request } from '@widget/api/lib/client'
import type {
  HubAssetItem,
  HubAssetKind,
  HubInstallationItem,
  HubScene,
  HubTemplateItem,
  HubTemplateStartResult,
} from '@widget/api/interface/hub'

export interface HubAssetQuery {
  kind?: HubAssetKind
  q?: string
  surface?: 'cloud' | 'desktop' | 'both'
  sort?: 'updated' | 'installs' | 'name'
  page?: number
  pageSize?: number
}

export interface HubPublishInput {
  kind: HubAssetKind
  name: string
  displayName: string
  description?: string
  category?: string
  tags?: string[]
  version?: string
  manifest: Record<string, unknown>
  sourceUrl?: string | null
  surface?: 'cloud' | 'desktop' | 'both'
}

/** Hub 资产目录、安装、升级与个人场景模版接口。 */
export const hubApi = {
  listAssets(query: HubAssetQuery = {}): Promise<{
    items: HubAssetItem[]
    total: number
    page: number
    pageSize: number
  }> {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) params.set(key, String(value))
    }
    const suffix = params.toString() === '' ? '' : `?${params.toString()}`
    return request(`/hub/assets${suffix}`, { method: 'GET' })
  },

  publishAsset(input: HubPublishInput): Promise<{ asset: HubAssetItem }> {
    return request('/hub/assets', { method: 'POST', body: JSON.stringify(input) })
  },

  submitAsset(assetId: string): Promise<{ asset: HubAssetItem }> {
    return request(`/hub/assets/${encodeURIComponent(assetId)}/submit`, { method: 'POST' })
  },

  installAsset(
    assetId: string,
    body: { strategy?: 'keep_local' | 'overwrite'; secrets?: Record<string, unknown> } = {},
  ): Promise<{ installation: HubInstallationItem; created: boolean }> {
    return request(`/hub/assets/${encodeURIComponent(assetId)}/install`, {
      method: 'POST',
      body: JSON.stringify(body),
    })
  },

  listInstallations(): Promise<{ items: HubInstallationItem[] }> {
    return request('/hub/installations', { method: 'GET' })
  },

  updateInstallation(
    installationId: string,
    strategy: 'keep_local' | 'overwrite' = 'keep_local',
  ): Promise<{ installation: HubInstallationItem; updated: boolean }> {
    return request(`/hub/installations/${encodeURIComponent(installationId)}`, {
      method: 'POST',
      body: JSON.stringify({ strategy }),
    })
  },

  uninstallInstallation(installationId: string): Promise<void> {
    return request(`/hub/installations/${encodeURIComponent(installationId)}`, {
      method: 'DELETE',
    })
  },

  listTemplates(scene?: HubScene): Promise<{ items: HubTemplateItem[] }> {
    const suffix = scene === undefined ? '' : `?scene=${encodeURIComponent(scene)}`
    return request(`/hub/templates${suffix}`, { method: 'GET' })
  },

  startTemplate(
    templateId: string,
    variables: Record<string, string> = {},
  ): Promise<HubTemplateStartResult> {
    return request(`/hub/templates/${encodeURIComponent(templateId)}/start`, {
      method: 'POST',
      body: JSON.stringify({ variables }),
    })
  },
}
