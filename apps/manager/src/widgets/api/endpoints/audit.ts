/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { AuditItem, AuditPageResponse } from '../interface/audit'
import type { ListParams, Page } from '../interface/common'
import { queryString, request } from '../lib/http'

/** 审计日志接口。 */
export const auditApi = {
  async listAuditLogs(
    token: string,
    params: ListParams & { action?: string } = {},
  ): Promise<Page<AuditItem>> {
    const body = await request<AuditPageResponse>(
      `/manager/audit-logs${queryString({ ...params })}`,
      { method: 'GET' },
      token,
    )
    return { items: body.logs, total: body.total, page: body.page, pageSize: body.pageSize }
  },
}
