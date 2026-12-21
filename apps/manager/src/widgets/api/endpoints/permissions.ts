/**
 * @name permissions.ts
 * @description 权限目录接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { PermissionItem } from '@widget/api/interface/roles'
import { request } from '@widget/api/lib/http'

/** 权限目录接口。 */
export const permissionsApi = {
  async listPermissions(token: string): Promise<PermissionItem[]> {
    const body = await request<{ permissions: PermissionItem[] }>(
      '/manager/permissions',
      { method: 'GET' },
      token,
    )
    return body.permissions
  },
}
