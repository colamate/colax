/**
 * @name users.ts
 * @description 注册用户管理接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ListParams, Page } from '@widget/api/interface/common'
import type { UserDetail, UserItem, UserPageResponse } from '@widget/api/interface/users'
import { queryString, request } from '@widget/api/lib/http'

/** 注册用户管理接口。 */
export const usersApi = {
  async listUsers(token: string, params: ListParams = {}): Promise<Page<UserItem>> {
    const body = await request<UserPageResponse>(
      `/manager/users${queryString({ ...params })}`,
      { method: 'GET' },
      token,
    )
    return { items: body.users, total: body.total, page: body.page, pageSize: body.pageSize }
  },

  async getUser(token: string, id: string): Promise<UserDetail> {
    const body = await request<{ user: UserDetail }>(
      `/manager/users/${encodeURIComponent(id)}`,
      { method: 'GET' },
      token,
    )
    return body.user
  },

  async updateUserStatus(token: string, id: string, status: UserItem['status']): Promise<UserItem> {
    const body = await request<{ user: UserItem }>(
      `/manager/users/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      token,
    )
    return body.user
  },

  async setUserOperator(token: string, id: string, operatorId: string | null): Promise<UserDetail> {
    const body = await request<{ user: UserDetail }>(
      `/manager/users/${encodeURIComponent(id)}/operator`,
      { method: 'PUT', body: JSON.stringify({ operatorId }) },
      token,
    )
    return body.user
  },

  async setUserRoles(token: string, id: string, roleCodes: string[]): Promise<string[]> {
    const body = await request<{ roles: string[] }>(
      `/manager/users/${encodeURIComponent(id)}/roles`,
      { method: 'PUT', body: JSON.stringify({ roleCodes }) },
      token,
    )
    return body.roles
  },
}
