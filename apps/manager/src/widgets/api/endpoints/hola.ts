/**
 * @name hola.ts
 * @description Alpha Admin 的 Hola 运营接口：会话看板/日志与运营商管理。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { Page } from '@widget/api/interface/common'
import type {
  AdminSessionDetail,
  AdminSessionItem,
  DashboardGranularity,
  DashboardSummary,
  OperatorDashboardSummary,
  OperatorDraft,
  OperatorItem,
  OperatorPageResponse,
  OperatorPatch,
  SessionLogParams,
  SessionPreviewResponse,
} from '@widget/api/interface/hola'
import { queryString, request } from '@widget/api/lib/http'

/** Alpha Admin 的 Hola 运营接口：会话看板/日志与运营商管理。 */
export const holaApi = {
  async sessionDashboard(
    token: string,
    granularity: DashboardGranularity,
  ): Promise<DashboardSummary> {
    const body = await request<{ dashboard: DashboardSummary }>(
      `/manager/hola/sessions/dashboard${queryString({ granularity })}`,
      { method: 'GET' },
      token,
    )
    return body.dashboard
  },

  async operatorDashboard(
    token: string,
    granularity: DashboardGranularity,
    operatorId?: string,
  ): Promise<OperatorDashboardSummary> {
    const body = await request<{ dashboard: OperatorDashboardSummary }>(
      `/manager/hola/operators/dashboard${queryString({ granularity, operatorId })}`,
      { method: 'GET' },
      token,
    )
    return body.dashboard
  },

  async listSessions(
    token: string,
    params: SessionLogParams = {},
  ): Promise<Page<AdminSessionItem>> {
    const body = await request<{
      sessions: AdminSessionItem[]
      total: number
      page: number
      pageSize: number
    }>(
      `/manager/hola/sessions${queryString({
        query: params.query,
        searchField: params.searchField,
        status: params.status,
        userId: params.userId,
        operatorId: params.operatorId,
        page: params.page,
        pageSize: params.pageSize,
      })}`,
      { method: 'GET' },
      token,
    )
    return { items: body.sessions, total: body.total, page: body.page, pageSize: body.pageSize }
  },

  async getSession(token: string, id: string): Promise<AdminSessionDetail> {
    const body = await request<{ session: AdminSessionDetail }>(
      `/manager/hola/sessions/${encodeURIComponent(id)}`,
      { method: 'GET' },
      token,
    )
    return body.session
  },

  async previewSession(token: string, id: string): Promise<SessionPreviewResponse> {
    return request<SessionPreviewResponse>(
      `/manager/hola/sessions/${encodeURIComponent(id)}/preview`,
      { method: 'GET' },
      token,
    )
  },

  async listOperators(
    token: string,
    params: {
      query?: string
      status?: 'active' | 'disabled'
      page?: number
      pageSize?: number
    } = {},
  ): Promise<Page<OperatorItem>> {
    const body = await request<OperatorPageResponse>(
      `/manager/hola/operators${queryString({
        query: params.query,
        status: params.status,
        page: params.page,
        pageSize: params.pageSize,
      })}`,
      { method: 'GET' },
      token,
    )
    return {
      items: body.operators,
      total: body.total,
      page: body.page,
      pageSize: body.pageSize,
    }
  },

  async createOperator(token: string, input: OperatorDraft): Promise<OperatorItem> {
    const body = await request<{ operator: OperatorItem }>(
      '/manager/hola/operators',
      { method: 'POST', body: JSON.stringify(input) },
      token,
    )
    return body.operator
  },

  async updateOperator(token: string, id: string, input: OperatorPatch): Promise<OperatorItem> {
    const body = await request<{ operator: OperatorItem }>(
      `/manager/hola/operators/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(input) },
      token,
    )
    return body.operator
  },

  async deleteOperator(token: string, id: string): Promise<void> {
    await request<void>(
      `/manager/hola/operators/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token,
    )
  },
}
