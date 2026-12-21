/**
 * @name harness.ts
 * @description Harness 聚合只读接口：资产计数 + 探针 + 能力面。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { HarnessStatus } from '@widget/api/interface/harness'
import { request } from '@widget/api/lib/client'

/** Harness 聚合只读接口：资产计数 + 探针 + 能力面。 */
export const harnessApi = {
  status(): Promise<{ harness: HarnessStatus }> {
    return request<{ harness: HarnessStatus }>('/openbot/harness/status', { method: 'GET' })
  },
}
