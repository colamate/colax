/**
 * @name audit.ts
 * @description 审计日志接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { AuditItem, AuditPageResponse } from '@widget/api/interface/audit'
import type { ListParams, Page } from '@widget/api/interface/common'
import { queryString, request } from '@widget/api/lib/http'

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
