/**
 * @name harness-status.ts
 * @description 把 Harness 聚合状态翻译成资产页可直接展示的一行文案。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { HarnessStatus } from '@widget/api/interface/harness'

/**
 * 把 Harness 聚合状态翻译成资产页可直接展示的一行文案。
 *
 * Server 探针失败只降级不断连，前端据此提示用户 live 数据不可用，
 * 而不是把整个资产页置空。
 *
 * @param status `/openbot/harness/status` 返回的 harness 体
 * @returns 中文状态文案
 */
export function describeHarnessStatus(status: HarnessStatus): string {
  if (status.degraded) {
    const reason =
      'reason' in status.portal && typeof status.portal.reason === 'string'
        ? `（${status.portal.reason}）`
        : ''
    return `live 数据不可用，仅显示本地资产${reason}`
  }
  const total =
    status.assets.skills +
    status.assets.mcpServers +
    status.assets.agents +
    status.assets.projects +
    status.assets.tasks +
    status.assets.resources
  return `live 已连接，本地资产共 ${String(total)} 项`
}
