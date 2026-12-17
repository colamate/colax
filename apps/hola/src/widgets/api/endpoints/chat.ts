/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { HostChatCommand } from '../interface/commands'
import type {
  ApprovalDecision,
  ApprovalRequestInfo,
  ChatFrame,
  ChatHistoryPage,
  ChatLiveSnapshot,
} from '../interface/sessions'
import { postChatStream, request } from '../lib/client'

/** 会话内 AI 对话接口（含 SSE 流）。 */
export const chatApi = {
  /** 读取 Host 侧斜杠命令目录，用于能力协商与菜单合并。 */
  listChatCommands(): Promise<{ commands: readonly HostChatCommand[] }> {
    return request<{ commands: readonly HostChatCommand[] }>('/openbot/chat/commands', {
      method: 'GET',
    })
  },

  listChatMessages(
    id: string,
    options: { before?: number; limit?: number } = {},
  ): Promise<ChatHistoryPage> {
    const query = new URLSearchParams()
    if (options.before !== undefined) query.set('before', String(options.before))
    if (options.limit !== undefined) query.set('limit', String(options.limit))
    const suffix = query.toString() === '' ? '' : `?${query.toString()}`
    return request<ChatHistoryPage>(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/messages${suffix}`,
      { method: 'GET' },
    )
  },

  /** 运行中会话的实时进度；空闲时 `live` 为 null。 */
  getChatLive(id: string): Promise<{ live: ChatLiveSnapshot | null }> {
    return request<{ live: ChatLiveSnapshot | null }>(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/live`,
      { method: 'GET' },
    )
  },

  /**
   * POST 一轮消息并消费 SSE 响应。EventSource 无法携带 bearer token，
   * 因此从普通已鉴权 fetch 读流。
   */
  async streamChatMessage(
    id: string,
    text: string,
    onFrame: (frame: ChatFrame) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    return postChatStream(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/messages`,
      JSON.stringify({ text }),
      onFrame,
      signal,
    )
  },

  async regenerateChatMessage(
    id: string,
    onFrame: (frame: ChatFrame) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    return postChatStream(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/regenerate`,
      undefined,
      onFrame,
      signal,
    )
  },

  /** 读取会话当前未决审批，刷新页面或 SSE 断开后恢复审批卡片。 */
  listPendingApprovals(id: string): Promise<{ approvals: ApprovalRequestInfo[] }> {
    return request<{ approvals: ApprovalRequestInfo[] }>(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/approvals`,
      { method: 'GET' },
    )
  },

  decideApproval(
    id: string,
    approvalId: string,
    decision: ApprovalDecision,
  ): Promise<{ resolved: boolean; decision: ApprovalDecision }> {
    return request<{ resolved: boolean; decision: ApprovalDecision }>(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/approvals/${encodeURIComponent(approvalId)}`,
      { method: 'POST', body: JSON.stringify({ decision }) },
    )
  },

  stopChat(id: string): Promise<{ stopped: boolean }> {
    return request<{ stopped: boolean }>(`/openbot/chat/sessions/${encodeURIComponent(id)}/stop`, {
      method: 'POST',
    })
  },
}
