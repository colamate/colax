/**
 * @name api.ts
 * @description 对外统一 API 入口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { auditApi } from '@widget/api/endpoints/audit'
import { authApi } from '@widget/api/endpoints/auth'
import { holaApi } from '@widget/api/endpoints/hola'
import { managersApi } from '@widget/api/endpoints/managers'
import { permissionsApi } from '@widget/api/endpoints/permissions'
import { rolesApi } from '@widget/api/endpoints/roles'
import { usersApi } from '@widget/api/endpoints/users'

/**
 * 对外统一 API 入口。
 * 仅做聚合导出；实现分布在 `endpoints/`（业务）、`lib/`（公共）、`interface/`（约束）。
 */
export const api = {
  ...authApi,
  ...holaApi,
  ...usersApi,
  ...managersApi,
  ...rolesApi,
  ...permissionsApi,
  ...auditApi,
}

export { ApiError } from '@widget/api/lib/http'
