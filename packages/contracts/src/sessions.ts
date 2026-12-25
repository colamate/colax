/**
 * @name sessions.ts
 * @description Colax packages/contracts/src/sessions.ts 的代码实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

export type SessionStatus = 'active' | 'archived'

export type PermissionPresetId = 'read-only' | 'workspace-write' | 'full-access'
export type SessionPermissionPreset = PermissionPresetId | null

export type SessionReasoningEffort = 'off' | 'low' | 'medium' | 'high' | 'max'

export type SessionRuntimeState = 'idle' | 'running' | 'error'

export type PlanStatus = 'pending' | 'approved' | 'rejected' | 'dismissed' | null

export interface SessionItem {
  readonly id: string
  readonly title: string
  readonly status: SessionStatus
  readonly pinned?: boolean
  readonly providerKind: string | null
  readonly model: string | null
  readonly reasoningEffort: string | null
  readonly contextWindow: number | null
  readonly maxOutput: number | null
  readonly projectId: string | null
  readonly workspaceDir: string | null
  readonly permissionPreset?: SessionPermissionPreset
  readonly planMode?: boolean
  readonly planDocument?: string | null
  readonly planStatus?: PlanStatus
  readonly goalText?: string | null
  readonly goalStatus?: 'active' | 'paused' | null
  readonly createdAt: string
  readonly updatedAt: string
  readonly runtimeState?: SessionRuntimeState
  readonly lastError?: string | null
  readonly searchMatch?: {
    readonly eventId: number
    readonly snippet: string
  } | null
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

export interface ChatUsage {
  readonly inputTokens: number
  readonly outputTokens: number
  readonly totalTokens: number
  readonly cacheReadTokens?: number
}

export interface ChatTool {
  readonly callId: string
  readonly name: string
  readonly arguments: string
  readonly output?: string
  readonly isError?: boolean
  readonly status: 'running' | 'done' | 'error'
  readonly finishedAt?: string
}

export interface DeliverableFile {
  readonly path: string
  readonly added: number
  readonly removed: number
}

export interface ChatNotice {
  readonly kind: string
  readonly status: 'running' | 'done' | 'error'
  readonly title: string
  readonly detail?: string
  readonly instructions?: string
  readonly files?: readonly DeliverableFile[]
  readonly delivered?: readonly { readonly path: string }[]
}

export interface ChatAttachment {
  readonly fileId?: string
  readonly name: string
  readonly kind: 'file' | 'image' | 'link'
  readonly size?: number
  readonly previewUrl?: string
}

export interface ChatMessage {
  readonly id: number
  readonly role: 'user' | 'assistant' | 'reasoning' | 'tool' | 'stopped' | 'error' | 'notice'
  readonly text: string
  readonly createdAt: string
  /** 失败事件的稳定错误码（如 CHAT_TIMEOUT），用于界面给出针对性操作。 */
  readonly code?: string
  readonly tool?: ChatTool
  readonly model?: string | null
  readonly usage?: ChatUsage
  readonly notice?: ChatNotice
  readonly attachments?: readonly ChatAttachment[]
  readonly pending?: boolean
  readonly streaming?: boolean
}

export const ERROR_CODES = {
  SESSION_NOT_FOUND: 'SESSION_NOT_FOUND',
  SESSION_EVENT_NOT_FOUND: 'SESSION_EVENT_NOT_FOUND',
  SESSION_EVENT_NOT_USER: 'SESSION_EVENT_NOT_USER',
} as const
