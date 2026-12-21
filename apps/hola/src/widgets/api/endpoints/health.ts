/**
 * @name health.ts
 * @description 部署探针：设置里的服务器连接状态卡片复用 `/healthz`。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ServerHealth } from '@widget/api/interface/health'
import { request } from '@widget/api/lib/client'

/** 部署探针：设置里的服务器连接状态卡片复用 `/healthz`。 */
export const healthApi = {
  health(): Promise<ServerHealth> {
    return request<ServerHealth>('/healthz', { method: 'GET' })
  },
}
