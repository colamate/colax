/**
 * @name roles.ts
 * @description 角色接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { RoleDraft, RoleItem } from '@widget/api/interface/roles'
import { queryString, request } from '@widget/api/lib/http'

/** 角色接口。 */
export const rolesApi = {
  async listRoles(token: string, scope?: RoleItem['scope']): Promise<RoleItem[]> {
    const body = await request<{ roles: RoleItem[] }>(
      `/manager/roles${queryString({ scope })}`,
      { method: 'GET' },
      token,
    )
    return body.roles
  },

  async createRole(token: string, draft: RoleDraft): Promise<RoleItem> {
    const body = await request<{ role: RoleItem }>(
      '/manager/roles',
      {
        method: 'POST',
        body: JSON.stringify(draft),
      },
      token,
    )
    return body.role
  },

  async updateRole(token: string, code: string, draft: Partial<RoleDraft>): Promise<RoleItem> {
    const body = await request<{ role: RoleItem }>(
      `/manager/roles/${encodeURIComponent(code)}`,
      { method: 'PATCH', body: JSON.stringify(draft) },
      token,
    )
    return body.role
  },

  async deleteRole(token: string, code: string): Promise<void> {
    await request<void>(`/manager/roles/${encodeURIComponent(code)}`, { method: 'DELETE' }, token)
  },
}
