/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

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

export interface SessionItem {
  readonly id: string
  readonly title: string
  readonly status: 'active' | 'archived'
  /** 是否置顶；置顶会话在侧栏中优先展示。 */
  readonly pinned?: boolean
  readonly providerKind: string | null
  readonly model: string | null
  readonly reasoningEffort: string | null
  readonly contextWindow: number | null
  readonly maxOutput: number | null
  readonly projectId: string | null
  readonly workspaceDir: string | null
  /** 会话级权限预设；null/缺省表示跟随新建会话默认偏好。 */
  readonly permissionPreset?: PermissionPresetId | null
  readonly planMode?: boolean
  readonly planDocument?: string | null
  readonly planStatus?: PlanStatus | null
  readonly goalText?: string | null
  readonly goalStatus?: 'active' | 'paused' | null
  readonly createdAt: string
  readonly updatedAt: string
  /** 运行时状态：正在生成 / 最近一次失败 / 空闲。 */
  readonly runtimeState?: SessionRuntimeState
  /** 全文搜索命中信息；仅搜索结果中存在。 */
  readonly searchMatch?: {
    readonly eventId: number
    readonly snippet: string
  } | null
  /** 最近一次失败的用户可读原因；仅 error 时有值。 */
  readonly lastError?: string | null
}

export interface SessionAttachment {
  readonly id: string
  readonly name: string
  readonly path: string
  readonly kind: 'file' | 'image' | 'link'
  readonly size: number | null
}

export interface SessionDetail extends SessionItem {
  readonly agentIds: string[]
  readonly attachments: SessionAttachment[]
}

export interface ChatTool {
  readonly callId: string
  readonly name: string
  readonly arguments: string
  readonly output?: string
  readonly isError?: boolean
  readonly status: 'running' | 'done' | 'error'
  /** 结果到达时间；历史来自事件落库时间，流式为客户端收到时间。 */
  readonly finishedAt?: string
}

export interface ChatUsage {
  readonly inputTokens: number
  readonly outputTokens: number
  readonly totalTokens: number
  readonly cacheReadTokens?: number
  readonly cacheWriteTokens?: number
}

export interface DeliverableFile {
  readonly path: string
  readonly added: number
  readonly removed: number
}

export interface ChatNotice {
  readonly kind:
    'command' | 'compaction' | 'approval' | 'question' | 'subagent' | 'skill' | 'deliverables'
  readonly status: 'running' | 'done' | 'error'
  readonly title: string
  readonly detail?: string
  /** 技能 Instructions 卡片正文；仅 kind=skill 时存在。 */
  readonly instructions?: string
  /** 本轮变更文件；仅 kind=deliverables 时存在。 */
  readonly files?: readonly DeliverableFile[]
  /** 显式交付文件；仅 kind=deliverables 时存在。 */
  readonly delivered?: readonly DeliverableFile[]
  /** 子代理子会话 id；仅 kind=subagent 时存在。 */
  readonly subagentId?: string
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
export interface ChatAttachment {
  readonly fileId?: string
  readonly name: string
  readonly kind: 'file' | 'image' | 'link'
  readonly size?: number
  readonly previewUrl?: string
}

export interface ChatMessage {
  readonly id: number
  /** `error` 来自持久化的 `chat/error` 事件，用于在历史里复现失败原因。 */
  readonly role: 'user' | 'assistant' | 'reasoning' | 'tool' | 'stopped' | 'error' | 'notice'
  readonly text: string
  readonly createdAt: string
  readonly tool?: ChatTool
  /** 实际生成该回复的模型 id；旧事件缺省时不伪造。 */
  readonly model?: string | null
  /** 本次助手消息的模型 token 用量。 */
  readonly usage?: ChatUsage
  /** 语义事件卡片；role=notice 时存在。 */
  readonly notice?: ChatNotice
  /** 本地排队中的用户消息标记。 */
  readonly pending?: boolean
  /** 本地流式草稿标记；历史消息不带该字段。 */
  readonly streaming?: boolean
  /** 用户消息携带的附件引用。 */
  readonly attachments?: readonly ChatAttachment[]
}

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
