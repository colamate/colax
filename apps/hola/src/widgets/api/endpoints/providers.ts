/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ProviderDraft, ProviderItem } from '../interface/providers'
import { request } from '../lib/client'

/** 模型供应商接口。 */
export const providersApi = {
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
