/**
 * @name api.ts
 * @description 对外统一 API 入口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { assetsApi } from './endpoints/assets'
import { authApi } from './endpoints/auth'
import { automationsApi } from './endpoints/automations'
import { chatApi } from './endpoints/chat'
import { harnessApi } from './endpoints/harness'
import { healthApi } from './endpoints/health'
import { hostApi } from './endpoints/host'
import { projectsApi } from './endpoints/projects'
import { providersApi } from './endpoints/providers'
import { resourcesApi } from './endpoints/resources'
import { sessionsApi } from './endpoints/sessions'
import { tasksApi } from './endpoints/tasks'
import { workspaceApi } from './endpoints/workspace'

/**
 * 对外统一 API 入口。
 * 仅做聚合导出；实现分布在 `endpoints/`（业务）、`lib/`（公共）、`interface/`（约束）。
 */
export const api = {
  ...authApi,
  ...sessionsApi,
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
  ...healthApi,
}

/** 登录态与过期事件属于公共 API 能力，对外保持同一入口导出。 */
export { AUTH_EXPIRED_EVENT, clearAuth, decode, readAuth, writeAuth } from './lib/auth-session'
export { ApiError } from './lib/http'
