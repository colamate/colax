/**
 * @name chat.ts
 * @description 会话内 AI 对话接口（含 SSE 流）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { HostChatCommand } from '@widget/api/interface/commands'
import type {
  ApprovalDecision,
  ApprovalRequestInfo,
  BackgroundJob,
  ChatAttachment,
  ChatFrame,
  ChatHistoryPage,
  ChatLiveSnapshot,
  MessageFeedback,
  PendingQuestionInfo,
  QuestionAnswer,
  SubagentSummary,
} from '@widget/api/interface/sessions'
import { postChatStream, request } from '@widget/api/lib/client'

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
    attachments: readonly ChatAttachment[] = [],
  ): Promise<void> {
    return postChatStream(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/messages`,
      JSON.stringify({
        text,
        ...(attachments.length === 0
          ? {}
          : {
              attachments: attachments.map((item) => ({
                ...(item.fileId === undefined ? {} : { fileId: item.fileId }),
                name: item.name,
                kind: item.kind,
                ...(item.size === undefined ? {} : { size: item.size }),
              })),
            }),
      }),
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

  listJobs(id: string): Promise<{ jobs: BackgroundJob[] }> {
    return request<{ jobs: BackgroundJob[] }>(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/jobs`,
      { method: 'GET' },
    )
  },

  listSubagents(id: string): Promise<{ subagents: SubagentSummary[] }> {
    return request<{ subagents: SubagentSummary[] }>(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/subagents`,
      { method: 'GET' },
    )
  },

  listFeedback(id: string): Promise<{ feedback: MessageFeedback[] }> {
    return request<{ feedback: MessageFeedback[] }>(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/feedback`,
      { method: 'GET' },
    )
  },

  submitFeedback(
    id: string,
    input: {
      messageId?: number
      rating: 'like' | 'dislike'
      category?: string
      note?: string
    },
  ): Promise<{ feedback: MessageFeedback }> {
    return request<{ feedback: MessageFeedback }>(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/feedback`,
      { method: 'POST', body: JSON.stringify(input) },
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

  /** 读取会话当前待回答提问（含超时可补答）。 */
  listPendingQuestions(id: string): Promise<{ questions: PendingQuestionInfo[] }> {
    return request<{ questions: PendingQuestionInfo[] }>(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/questions`,
      { method: 'GET' },
    )
  },

  answerQuestion(
    id: string,
    questionId: string,
    answers: readonly QuestionAnswer[],
  ): Promise<{ resolved: boolean; expired: boolean }> {
    return request<{ resolved: boolean; expired: boolean }>(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/questions/${encodeURIComponent(questionId)}`,
      { method: 'POST', body: JSON.stringify({ answers }) },
    )
  },

  holdQuestion(id: string, questionId: string): Promise<{ question: PendingQuestionInfo }> {
    return request<{ question: PendingQuestionInfo }>(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/questions/${encodeURIComponent(questionId)}/hold`,
      { method: 'POST' },
    )
  },

  stopChat(id: string): Promise<{ stopped: boolean }> {
    return request<{ stopped: boolean }>(`/openbot/chat/sessions/${encodeURIComponent(id)}/stop`, {
      method: 'POST',
    })
  },
}
