/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { auditApi } from './endpoints/audit'
import { authApi } from './endpoints/auth'
import { managersApi } from './endpoints/managers'
import { permissionsApi } from './endpoints/permissions'
import { rolesApi } from './endpoints/roles'
import { usersApi } from './endpoints/users'

/**
 * 对外统一 API 入口。
 * 仅做聚合导出；实现分布在 `endpoints/`（业务）、`lib/`（公共）、`interface/`（约束）。
 */
export const api = {
  ...authApi,
  ...usersApi,
  ...managersApi,
  ...rolesApi,
  ...permissionsApi,
  ...auditApi,
}

export { ApiError } from './lib/http'
