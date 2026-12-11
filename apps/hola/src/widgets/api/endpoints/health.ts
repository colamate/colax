/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { ServerHealth } from '../interface/health'
import { request } from '../lib/client'

/** 部署探针：设置里的服务器连接状态卡片复用 `/healthz`。 */
export const healthApi = {
  health(): Promise<ServerHealth> {
    return request<ServerHealth>('/healthz', { method: 'GET' })
  },
}
