/**
 * @name managers.ts
 * @description 管理员账号接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ListParams, Page } from '@widget/api/interface/common'
import type { ManagerDraft, ManagerItem, ManagerPageResponse } from '@widget/api/interface/managers'
import { queryString, request } from '@widget/api/lib/http'

/** 管理员账号接口。 */
export const managersApi = {
  async listManagers(token: string, params: ListParams = {}): Promise<Page<ManagerItem>> {
    const body = await request<ManagerPageResponse>(
      `/manager/managers${queryString({ ...params })}`,
      { method: 'GET' },
      token,
    )
    return { items: body.managers, total: body.total, page: body.page, pageSize: body.pageSize }
  },

  async createManager(token: string, draft: ManagerDraft): Promise<ManagerItem> {
    const body = await request<{ manager: ManagerItem }>(
      '/manager/managers',
      { method: 'POST', body: JSON.stringify(draft) },
      token,
    )
    return body.manager
  },

  async updateManagerStatus(
    token: string,
    id: string,
    status: ManagerItem['status'],
  ): Promise<ManagerItem> {
    const body = await request<{ manager: ManagerItem }>(
      `/manager/managers/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      token,
    )
    return body.manager
  },

  async setManagerRoles(token: string, id: string, roleCodes: string[]): Promise<string[]> {
    const body = await request<{ roles: string[] }>(
      `/manager/managers/${encodeURIComponent(id)}/roles`,
      { method: 'PUT', body: JSON.stringify({ roleCodes }) },
      token,
    )
    return body.roles
  },
}
