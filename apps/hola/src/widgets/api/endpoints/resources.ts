/**
 * @name resources.ts
 * @description 资源接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type {
  ResourceDraft,
  ResourceItem,
  ResourcePatch,
  ResourcesQuery,
} from '@widget/api/interface/resources'
import { request } from '@widget/api/lib/client'

/** 资源接口。 */
export const resourcesApi = {
  listResources(query: ResourcesQuery = {}): Promise<{ resources: ResourceItem[] }> {
    const params = new URLSearchParams()
    if (query.kind !== undefined) params.set('kind', query.kind)
    if (query.projectId !== undefined) params.set('projectId', query.projectId)
    const suffix = params.size === 0 ? '' : `?${params.toString()}`
    return request<{ resources: ResourceItem[] }>(`/openbot/resources${suffix}`, { method: 'GET' })
  },

  createResource(input: ResourceDraft): Promise<{ resource: ResourceItem }> {
    return request<{ resource: ResourceItem }>('/openbot/resources', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  updateResource(id: string, patch: ResourcePatch): Promise<{ resource: ResourceItem }> {
    return request<{ resource: ResourceItem }>(`/openbot/resources/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteResource(id: string): Promise<void> {
    return request<void>(`/openbot/resources/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },
}
