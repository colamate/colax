/**
 * @name health.ts
 * @description `/healthz` 的最小投影，仅用于设置里的连接状态卡片。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** `/healthz` 的最小投影，仅用于设置里的连接状态卡片。 */
export interface ServerHealth {
  readonly status: 'ok'
  readonly service: string
  readonly env: string
  readonly uptime: number
  readonly timestamp: string
}
