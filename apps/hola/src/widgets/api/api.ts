/**
 * @name api.ts
 * @description 对外统一 API 入口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { assetsApi } from '@widget/api/endpoints/assets'
import { authApi } from '@widget/api/endpoints/auth'
import { automationsApi } from '@widget/api/endpoints/automations'
import { chatApi } from '@widget/api/endpoints/chat'
import { fsApi } from '@widget/api/endpoints/fs'
import { harnessApi } from '@widget/api/endpoints/harness'
import { healthApi } from '@widget/api/endpoints/health'
import { hostApi } from '@widget/api/endpoints/host'
import { hubApi } from '@widget/api/endpoints/hub'
import { projectsApi } from '@widget/api/endpoints/projects'
import { providersApi } from '@widget/api/endpoints/providers'
import { resourcesApi } from '@widget/api/endpoints/resources'
import { sessionsApi } from '@widget/api/endpoints/sessions'
import { tasksApi } from '@widget/api/endpoints/tasks'
import { webcliApi } from '@widget/api/endpoints/webcli'
import { workspaceApi } from '@widget/api/endpoints/workspace'

/**
 * 对外统一 API 入口。
 * 仅做聚合导出；实现分布在 `endpoints/`（业务）、`lib/`（公共）、`interface/`（约束）。
 */
export const api = {
  ...authApi,
  ...sessionsApi,
  ...fsApi,
  ...hostApi,
  ...chatApi,
  ...projectsApi,
  ...providersApi,
  ...assetsApi,
  ...automationsApi,
  ...tasksApi,
  ...workspaceApi,
  ...resourcesApi,
  ...harnessApi,
  ...webcliApi,
  ...hubApi,
  ...healthApi,
}

/** 登录态与过期事件属于公共 API 能力，对外保持同一入口导出。 */
export {
  AUTH_EXPIRED_EVENT,
  clearAuth,
  decode,
  readAuth,
  writeAuth,
} from '@widget/api/lib/auth-session'
export { ApiError } from '@widget/api/lib/http'
