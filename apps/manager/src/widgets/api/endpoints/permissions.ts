/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { PermissionItem } from '../interface/roles'
import { request } from '../lib/http'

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
