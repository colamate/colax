/**
 * @name sessions.ts
 * @description 会话与事件接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type {
  PlanStatus,
  SessionDetail,
  SessionDraft,
  SessionEvent,
  SessionExportFormat,
  SessionItem,
  SessionPlanState,
} from '@widget/api/interface/sessions'
import { request, requestBlob } from '@widget/api/lib/client'

export interface UploadedSessionFile {
  readonly id: string
  readonly name: string
  readonly mimeType: string
  readonly size: number
}

/** 会话与事件接口。 */
export const sessionsApi = {
  listSessions(status?: 'active' | 'archived'): Promise<{ sessions: SessionItem[] }> {
    const query = status === undefined ? '' : `?status=${status}`
    return request<{ sessions: SessionItem[] }>(`/sessions${query}`, { method: 'GET' })
  },

  getSession(id: string): Promise<{ session: SessionDetail }> {
    return request<{ session: SessionDetail }>(`/sessions/${encodeURIComponent(id)}`, {
      method: 'GET',
    })
  },

  createSession(draft: SessionDraft): Promise<{ session: SessionDetail }> {
    return request<{ session: SessionDetail }>('/sessions', {
      method: 'POST',
      body: JSON.stringify(draft),
    })
  },

  updateSession(
    id: string,
    patch: Partial<SessionDraft> & { status?: 'active' | 'archived'; pinned?: boolean },
  ): Promise<{ session: SessionDetail }> {
    return request<{ session: SessionDetail }>(`/sessions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  forkSession(id: string): Promise<{ session: SessionDetail }> {
    return request<{ session: SessionDetail }>(`/sessions/${encodeURIComponent(id)}/fork`, {
      method: 'POST',
    })
  },

  /** 从指定用户消息之前创建编辑分支并返回新会话；源会话保持不变。 */
  branchSession(id: string, beforeEventId: number): Promise<{ session: SessionDetail }> {
    return request<{ session: SessionDetail }>(`/sessions/${encodeURIComponent(id)}/branch`, {
      method: 'POST',
      body: JSON.stringify({ beforeEventId }),
    })
  },

  /** 按标题与聊天消息全文搜索当前用户会话。 */
  searchSessions(q: string, limit = 30): Promise<{ sessions: SessionItem[] }> {
    const params = new URLSearchParams({ q, limit: String(limit) })
    return request<{ sessions: SessionItem[] }>(`/sessions/search?${params.toString()}`, {
      method: 'GET',
    })
  },

  deleteSession(id: string): Promise<void> {
    return request<void>(`/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  /** 批量软删除会话；不属于当前用户的 id 会被服务端静默忽略。 */
  deleteSessions(ids: readonly string[]): Promise<{ deleted: number; ids: string[] }> {
    return request<{ deleted: number; ids: string[] }>('/sessions/batch-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    })
  },

  uploadSessionFile(
    id: string,
    input: { name: string; mimeType: string; dataBase64: string },
  ): Promise<{ file: UploadedSessionFile }> {
    return request<{ file: UploadedSessionFile }>(`/sessions/${encodeURIComponent(id)}/files`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  fetchSessionFileBlob(id: string, fileId: string): Promise<Blob> {
    return requestBlob(
      `/sessions/${encodeURIComponent(id)}/files/${encodeURIComponent(fileId)}/content`,
    )
  },

  setGoal(
    id: string,
    text: string,
  ): Promise<{ goal: { goalText: string | null; goalStatus: 'active' | 'paused' | null } }> {
    return request<{ goal: { goalText: string | null; goalStatus: 'active' | 'paused' | null } }>(
      `/sessions/${encodeURIComponent(id)}/goal`,
      { method: 'PUT', body: JSON.stringify({ text }) },
    )
  },

  setGoalStatus(
    id: string,
    status: 'active' | 'paused',
  ): Promise<{ goal: { goalText: string | null; goalStatus: 'active' | 'paused' | null } }> {
    return request<{ goal: { goalText: string | null; goalStatus: 'active' | 'paused' | null } }>(
      `/sessions/${encodeURIComponent(id)}/goal/status`,
      { method: 'POST', body: JSON.stringify({ status }) },
    )
  },

  clearGoal(
    id: string,
  ): Promise<{ goal: { goalText: string | null; goalStatus: 'active' | 'paused' | null } }> {
    return request<{ goal: { goalText: string | null; goalStatus: 'active' | 'paused' | null } }>(
      `/sessions/${encodeURIComponent(id)}/goal`,
      { method: 'DELETE' },
    )
  },

  setPlanMode(id: string, enabled: boolean): Promise<{ plan: SessionPlanState }> {
    return request<{ plan: SessionPlanState }>(`/sessions/${encodeURIComponent(id)}/plan/mode`, {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    })
  },

  decidePlan(id: string, decision: PlanStatus): Promise<{ plan: SessionPlanState }> {
    return request<{ plan: SessionPlanState }>(
      `/sessions/${encodeURIComponent(id)}/plan/decision`,
      { method: 'POST', body: JSON.stringify({ decision }) },
    )
  },

  listEvents(id: string): Promise<{ events: SessionEvent[] }> {
    return request<{ events: SessionEvent[] }>(`/sessions/${encodeURIComponent(id)}/events`, {
      method: 'GET',
    })
  },

  /** 下载会话导出内容；缺省 Markdown，可切换 JSON。 */
  exportSession(id: string, format: SessionExportFormat): Promise<Blob> {
    return requestBlob(
      `/sessions/${encodeURIComponent(id)}/export?format=${format}`,
      false,
      '会话导出失败',
    )
  },
}
