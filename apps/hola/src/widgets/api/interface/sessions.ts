/**
 * @name sessions.ts
 * @description 计划文档审阅状态。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type {
  SessionItem,
  SessionAttachment,
  SessionDetail,
  ChatTool,
  ChatUsage,
  ChatNotice,
  ChatMessage,
  ChatAttachment,
} from '@colax/contracts'

export type {
  SessionItem,
  SessionAttachment,
  SessionDetail,
  ChatTool,
  ChatUsage,
  ChatNotice,
  ChatMessage,
  ChatAttachment,
} from '@colax/contracts'
import type { PermissionPresetId } from '../../../common/config/permissions'

/** 计划文档审阅状态。 */
export type PlanStatus = 'pending' | 'approved' | 'rejected' | 'dismissed'

export interface SessionPlanState {
  readonly planMode: boolean
  readonly planDocument: string | null
  readonly planStatus: PlanStatus | null
}

/** 会话导出可选的格式。 */
export type SessionExportFormat = 'markdown' | 'json'

/** 会话与消息流的 Request/Response 约束。 */

export type SessionRuntimeState = 'idle' | 'running' | 'error'

export interface DeliverableFile {
  readonly path: string
  readonly added: number
  readonly removed: number
}

export interface BackgroundJob {
  readonly id: string
  readonly name: string
  readonly label?: string
  readonly status: 'running' | 'done' | 'error'
  readonly startedAt: string
  readonly finishedAt?: string
  readonly durationMs?: number
  readonly output?: string
}

export interface SubagentSummary {
  readonly id: string
  readonly title: string
  readonly status: 'running' | 'done' | 'error'
  readonly detail?: string
  readonly updatedAt: string
}

/** 消息反馈记录（只写日志事件，不进入模型上下文）。 */
export interface MessageFeedback {
  readonly id: number
  readonly messageId: number | null
  readonly rating: 'like' | 'dislike'
  readonly category: string | null
  readonly note: string | null
  readonly createdAt: string
}

/** 消息附件引用：fileId 指向会话上传文件，previewUrl 仅本地乐观消息使用。 */

/** 历史消息分页结果；nextCursor 为更早消息的游标（事件 id）。 */
export interface ChatHistoryPage {
  readonly messages: ChatMessage[]
  readonly hasMore: boolean
  readonly nextCursor: number | null
}

/** 运行中会话的实时快照：SSE 断开后前端靠它继续显示进度。 */
export interface ChatLiveSnapshot {
  readonly status: 'starting' | 'running' | 'idle'
  readonly reasoning: string
  readonly text: string
  readonly tools: ReadonlyArray<{
    readonly callId: string
    readonly name: string
    readonly status: 'running' | 'done' | 'error'
  }>
  readonly updatedAt: number
}

/** 等待用户决定的审批请求。 */
export interface ApprovalRequestInfo {
  readonly id: string
  readonly sessionId: string
  readonly requestId: string
  readonly toolName: string
  readonly reason?: string
  readonly input?: string
  readonly createdAt: number
  readonly timeoutAt: number
}

export type ApprovalDecision = 'approved' | 'rejected'
export type ApprovalResolutionSource = 'user' | 'timeout' | 'cancelled'

/** 单个提问的选项与条目。 */
export interface QuestionOption {
  readonly label: string
  readonly value: string
  readonly description?: string
}

export interface QuestionItem {
  readonly id: string
  readonly question: string
  readonly header?: string
  readonly options: readonly QuestionOption[]
  readonly multiSelect: boolean
}

/** 等待用户回答的提问卡片数据。 */
export interface PendingQuestionInfo {
  readonly id: string
  readonly sessionId: string
  readonly requestId: string
  readonly items: readonly QuestionItem[]
  readonly toolCallId?: string
  readonly createdAt: number
  readonly timeoutAt: number
  readonly expired: boolean
}

/** 批量提交中的单题回答。 */
export interface QuestionAnswer {
  readonly questionId: string
  readonly selected: readonly string[]
  readonly text?: string
  readonly skipped?: boolean
}

export type ChatFrame =
  | { type: 'status'; status: 'starting' | 'running' | 'idle' }
  | { type: 'assistant'; text: string; model?: string; usage?: ChatUsage }
  | { type: 'notice'; notice: ChatNotice }
  | { type: 'assistant-delta'; text: string }
  | { type: 'reasoning'; text: string }
  | { type: 'reasoning-delta'; text: string }
  | { type: 'tool-call'; callId: string; name: string; arguments: string }
  | { type: 'tool-result'; callId: string; output: string; isError: boolean }
  | { type: 'error'; code?: string; message: string }
  | { type: 'approval-requested'; approval: ApprovalRequestInfo }
  | {
      type: 'approval-resolved'
      approvalId: string
      decision: ApprovalDecision
      source: ApprovalResolutionSource
    }
  | { type: 'question-requested'; question: PendingQuestionInfo }
  | { type: 'question-updated'; question: PendingQuestionInfo }
  | { type: 'question-expired'; questionId: string }
  | { type: 'question-resolved'; questionId: string; late: boolean }
  | { type: 'stopped' }
  | { type: 'done' }

export interface SessionEvent {
  readonly id: number
  readonly sessionId: string
  readonly seq: number
  readonly type: string
  readonly payload: Record<string, unknown>
  readonly createdAt: string
}

export interface SessionDraft {
  readonly title: string
  readonly providerKind?: 'openai' | 'anthropic' | 'deepseek' | 'custom' | null
  readonly model?: string | null
  readonly reasoningEffort?: 'off' | 'low' | 'medium' | 'high' | 'max' | null
  readonly contextWindow?: number | null
  readonly maxOutput?: number | null
  readonly projectId?: string | null
  readonly workspaceDir?: string | null
  readonly permissionPreset?: PermissionPresetId | null
  readonly agentIds?: string[]
  readonly attachments?: Array<{
    readonly name: string
    readonly path: string
    readonly kind?: 'file' | 'image' | 'link'
    readonly size?: number
  }>
}
