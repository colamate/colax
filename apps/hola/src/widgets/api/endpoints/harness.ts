/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { HarnessStatus } from '../interface/harness'
import { request } from '../lib/client'

/** Harness 聚合只读接口：资产计数 + 探针 + 能力面。 */
export const harnessApi = {
  status(): Promise<{ harness: HarnessStatus }> {
    return request<{ harness: HarnessStatus }>('/openbot/harness/status', { method: 'GET' })
  },
}
