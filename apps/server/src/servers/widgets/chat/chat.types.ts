/**
 * @name chat.types.ts
 * @description Tool invocation attached to a persisted chat entry.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** Tool invocation attached to a persisted chat entry. */
export interface ChatTool {
  callId: string
  name: string
  arguments: string
  output?: string
  isError?: boolean
  status: 'running' | 'done' | 'error'
  /** 结果事件落库时间；用于会话页计算工具耗时。 */
  finishedAt?: string
}

/** 单次模型调用的 token 用量；字段名与 DSH usage 保持一致。 */
export interface ChatUsage {
  inputTokens: number
  outputTokens: number
  totalTokens: number
  cacheReadTokens?: number
  cacheWriteTokens?: number
}

import type {
  ApprovalDecision,
  ApprovalRequestInfo,
  ApprovalResolutionSource,
} from '@widget/chat/chat.approvals.js'
import type { PendingQuestionInfo } from '@widget/chat/chat.questions.js'
import type { DeliverableFile } from '@widget/chat/chat.deliverables.js'

/** DSH 语义事件卡片：命令 / 压缩 / 审批 / 提问 / 子代理 / 技能指令 / 交付物。 */
export interface ChatNotice {
  kind: 'command' | 'compaction' | 'approval' | 'question' | 'subagent' | 'skill' | 'deliverables'
  status: 'running' | 'done' | 'error'
  title: string
  detail?: string
  /** 技能 Instructions 卡片正文；仅 kind=skill 时存在。 */
  instructions?: string
  /** 本轮变更文件；仅 kind=deliverables 时存在。 */
  files?: readonly DeliverableFile[]
  /** 显式交付文件路径；仅 kind=deliverables 时存在。 */
  delivered?: readonly DeliverableFile[]
  /** 子代理子会话 id；仅 kind=subagent 时存在。 */
  subagentId?: string
}

/** 用户消息携带的已上传附件引用。 */
export interface ChatAttachment {
  readonly fileId?: string
  readonly name: string
  readonly kind?: 'file' | 'image' | 'link'
  readonly size?: number
}

/** One persisted chat bubble / reasoning block / tool card. */
export interface ChatMessage {
  id: number
  /** `error` 来自 `chat/error` 事件，用于在历史里复现失败原因。 */
  role: 'user' | 'assistant' | 'reasoning' | 'tool' | 'stopped' | 'error' | 'notice'
  text: string
  createdAt: string
  tool?: ChatTool
  /** 实际生成该回复的模型 id；历史事件缺省时不伪造。 */
  model?: string
  /** 本次助手消息对应的模型 token 用量。 */
  usage?: ChatUsage
  /** 语义事件卡片内容；仅 role=notice 时存在。 */
  notice?: ChatNotice
  attachments?: readonly ChatAttachment[]
}

/** Frames the SSE route forwards to the browser. */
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

/** One transient frame mirrored from the Host over stderr. */
export interface AssistantStreamPayload {
  sessionId: string
  frame: {
    type: string
    chunk?: { type?: string; text?: string }
  }
}

/** 会话启动运行时所需的最小投影。 */
export interface SessionLike {
  id: string
  workspaceDir: string | null
  providerKind: string | null
  model: string | null
  /** 会话级推理等级；null 表示跟随模型默认值。 */
  reasoningEffort: string | null
  /** 会话级上下文窗口与输出上限；null 表示跟随模型目录或供应商默认。 */
  contextWindow: number | null
  maxOutput: number | null
}

/** Harness SDK 的 JSON-RPC 帧。 */
export interface RpcFrame {
  id?: number
  method?: string
  params?: Record<string, unknown>
  result?: unknown
  error?: { code?: number; message?: string }
}

/** 等待 SDK 响应的请求句柄。 */
export interface Pending {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

export type NotificationHandler = (frame: RpcFrame) => void
