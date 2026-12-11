/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** `/healthz` 的最小投影，仅用于设置里的连接状态卡片。 */
export interface ServerHealth {
  readonly status: 'ok'
  readonly service: string
  readonly env: string
  readonly uptime: number
  readonly timestamp: string
}
