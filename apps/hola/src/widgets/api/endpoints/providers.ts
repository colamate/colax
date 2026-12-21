/**
 * @name providers.ts
 * @description 模型供应商接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type {
  ProviderDraft,
  ProviderItem,
  ProviderKindMeta,
  ProviderTestDraft,
  ProviderTestResult,
  VendorEntry,
} from '@widget/api/interface/providers'
import { request } from '@widget/api/lib/client'

/** 模型供应商接口。 */
export const providersApi = {
  /** 厂商目录：接线协议、默认端点与旗舰模型，用于新建时一键填入。 */
  listVendors(): Promise<{ vendors: VendorEntry[] }> {
    return request<{ vendors: VendorEntry[] }>('/openbot/providers/vendors', { method: 'GET' })
  },

  /** 供应商类型元数据：展示名、接线协议与默认值，前端表单与之对齐。 */
  listKinds(): Promise<{ kinds: ProviderKindMeta[] }> {
    return request<{ kinds: ProviderKindMeta[] }>('/openbot/providers/kinds', { method: 'GET' })
  },

  /** 只读连通性探针：验证网关并拉取模型列表，不落库、不回传密钥。 */
  testProvider(draft: ProviderTestDraft): Promise<ProviderTestResult> {
    return request<ProviderTestResult>('/openbot/providers/test', {
      method: 'POST',
      body: JSON.stringify(draft),
    })
  },
  /** 列出当前用户的供应商，默认项与优先级由服务端排序。 */
  listProviders(): Promise<{ providers: ProviderItem[] }> {
    return request<{ providers: ProviderItem[] }>('/openbot/providers', { method: 'GET' })
  },

  createProvider(draft: ProviderDraft): Promise<{ provider: ProviderItem }> {
    return request<{ provider: ProviderItem }>('/openbot/providers', {
      method: 'POST',
      body: JSON.stringify(draft),
    })
  },

  updateProvider(id: string, patch: Partial<ProviderDraft>): Promise<{ provider: ProviderItem }> {
    return request<{ provider: ProviderItem }>(`/openbot/providers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteProvider(id: string): Promise<void> {
    return request<void>(`/openbot/providers/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },
}
