/**
 * @name session.schemas.ts
 * @description 会话级推理等级；与 SDK `reasoningEffort` 的可选值对齐。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { z } from 'zod'

import { AbsolutePathSchema } from '@widget/openbot/shared.js'

export const SessionStatusSchema = z.enum(['active', 'archived'])

/** 会话级推理等级；与 SDK `reasoningEffort` 的可选值对齐。 */
export const SessionReasoningEffortSchema = z.enum(['off', 'low', 'medium', 'high', 'max'])

/** 会话权限预设；与 DSH `/permission <preset>` 取值对齐。 */
export const SessionPermissionPresetSchema = z.enum(['read-only', 'workspace-write', 'full-access'])
export type SessionPermissionPreset = z.infer<typeof SessionPermissionPresetSchema>

export const SessionAttachmentSchema = z.object({
  name: z.string().trim().min(1).max(255),
  path: z.string().trim().min(1).max(1024),
  kind: z.enum(['file', 'image', 'link']).optional(),
  size: z.number().int().nonnegative().optional(),
})

export const CreateSessionSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  providerKind: z.enum(['openai', 'anthropic', 'deepseek', 'custom']).optional(),
  model: z.string().trim().max(128).optional(),
  /** 会话级推理等级；省略时跟随模型默认值。 */
  reasoningEffort: SessionReasoningEffortSchema.optional(),
  contextWindow: z.number().int().positive().max(10_000_000).optional(),
  maxOutput: z.number().int().positive().max(10_000_000).optional(),
  projectId: z.string().uuid().nullable().optional(),
  workspaceDir: AbsolutePathSchema.nullable().optional(),
  permissionPreset: SessionPermissionPresetSchema.nullable().optional(),
  agentIds: z.array(z.string().uuid()).max(20).optional(),
  attachments: z.array(SessionAttachmentSchema).max(50).optional(),
})

export const UpdateSessionSchema = z
  .object({
    title: z.string().trim().min(1).max(255).optional(),
    status: SessionStatusSchema.optional(),
    pinned: z.boolean().optional(),
    providerKind: z.enum(['openai', 'anthropic', 'deepseek', 'custom']).nullable().optional(),
    model: z.string().trim().max(128).nullable().optional(),
    reasoningEffort: SessionReasoningEffortSchema.nullable().optional(),
    contextWindow: z.number().int().positive().max(10_000_000).nullable().optional(),
    maxOutput: z.number().int().positive().max(10_000_000).nullable().optional(),
    projectId: z.string().uuid().nullable().optional(),
    workspaceDir: AbsolutePathSchema.nullable().optional(),
    permissionPreset: SessionPermissionPresetSchema.nullable().optional(),
    agentIds: z.array(z.string().uuid()).max(20).optional(),
    attachments: z.array(SessionAttachmentSchema).max(50).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })

export const PlanModeSchema = z.object({
  enabled: z.boolean(),
})

export const UploadSessionFileSchema = z.object({
  name: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(128).optional(),
  dataBase64: z.string().min(1),
})

export const SetGoalSchema = z.object({
  text: z.string().trim().min(1).max(2000),
})

export const GoalStatusSchema = z.object({
  status: z.enum(['active', 'paused']),
})

export const PlanDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected', 'dismissed']),
})

export const AppendEventSchema = z.object({
  type: z.string().trim().min(1).max(64),
  payload: z.record(z.string(), z.unknown()),
})

export const BatchDeleteSessionsSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
})

/** 会话导出查询参数；缺省按 Markdown 导出。 */
export const SessionExportQuerySchema = z.object({
  format: z.enum(['markdown', 'json']).optional(),
})

/** 从指定用户消息之前创建分支；事件 id 必须属于源会话。 */
export const BranchSessionSchema = z.object({
  beforeEventId: z.number().int().positive(),
})

export const ListSessionsQuerySchema = z.object({
  status: SessionStatusSchema.optional(),
  projectId: z.string().uuid().optional(),
})
