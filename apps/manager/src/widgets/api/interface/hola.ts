/**
 * @name hola.ts
 * @description Alpha Admin 的 Hola 运营域（会话看板/日志与运营商）Request/Response 约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export type DashboardGranularity = 'today' | 'day' | 'week' | 'month'

export interface DashboardTotals {
  users: number
  sessions: number
}

export interface DashboardPoint extends DashboardTotals {
  key: string
  label: string
  start: string
  end: string
}

export interface DashboardSummary {
  granularity: DashboardGranularity
  from: string
  to: string
  totals: DashboardTotals
  points: DashboardPoint[]
}

export interface OperatorBreakdown extends DashboardTotals {
  operatorId: string | null
  operatorName: string
  operatorCode: string | null
}

export interface OperatorDashboardSummary extends DashboardSummary {
  breakdown: OperatorBreakdown[]
}

export interface OperatorItem {
  id: string
  code: string
  name: string
  contactName: string | null
  contactEmail: string | null
  contactPhone: string | null
  description: string | null
  status: 'active' | 'disabled'
  userCount: number
  createdAt: string
  updatedAt: string
}

export interface OperatorPageResponse {
  operators: OperatorItem[]
  total: number
  page: number
  pageSize: number
}

export interface OperatorDraft {
  code: string
  name: string
  contactName?: string
  contactEmail?: string
  contactPhone?: string
  description?: string
  status?: 'active' | 'disabled'
}

export interface OperatorPatch {
  code?: string
  name?: string
  contactName?: string | null
  contactEmail?: string | null
  contactPhone?: string | null
  description?: string | null
  status?: 'active' | 'disabled'
}

export type SessionSearchField = 'all' | 'title' | 'user' | 'sessionId' | 'model'

export interface AdminSessionItem {
  id: string
  title: string
  status: 'active' | 'archived'
  ownerId: string
  ownerEmail: string
  ownerName: string
  ownerStatus: 'active' | 'disabled'
  operatorId: string | null
  operatorName: string | null
  providerKind: string | null
  model: string | null
  workspaceDir: string | null
  messageCount: number
  createdAt: string
  updatedAt: string
}

export interface AdminSessionDetail extends AdminSessionItem {
  eventCount: number
  attachmentCount: number
  fileCount: number
  lastMessageAt: string | null
}

export interface SessionPreviewMessage {
  id: number
  seq: number
  role: 'user' | 'assistant'
  text: string
  model: string | null
  createdAt: string
}

export interface SessionPreviewResponse {
  sessionId: string
  title: string
  messages: SessionPreviewMessage[]
}

export interface SessionLogParams {
  query?: string
  searchField?: SessionSearchField
  status?: 'active' | 'archived'
  userId?: string
  operatorId?: string
  page?: number
  pageSize?: number
}
