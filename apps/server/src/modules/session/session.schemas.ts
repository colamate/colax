/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { z } from 'zod'

import { AbsolutePathSchema } from '../openbot/shared.js'

export const SessionStatusSchema = z.enum(['active', 'archived'])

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
  projectId: z.string().uuid().nullable().optional(),
  workspaceDir: AbsolutePathSchema.nullable().optional(),
  agentIds: z.array(z.string().uuid()).max(20).optional(),
  attachments: z.array(SessionAttachmentSchema).max(50).optional(),
})

export const UpdateSessionSchema = z
  .object({
    title: z.string().trim().min(1).max(255).optional(),
    status: SessionStatusSchema.optional(),
    providerKind: z.enum(['openai', 'anthropic', 'deepseek', 'custom']).nullable().optional(),
    model: z.string().trim().max(128).nullable().optional(),
    projectId: z.string().uuid().nullable().optional(),
    workspaceDir: AbsolutePathSchema.nullable().optional(),
    agentIds: z.array(z.string().uuid()).max(20).optional(),
    attachments: z.array(SessionAttachmentSchema).max(50).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })

export const AppendEventSchema = z.object({
  type: z.string().trim().min(1).max(64),
  payload: z.record(z.string(), z.unknown()),
})

export const BatchDeleteSessionsSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
})

export const ListSessionsQuerySchema = z.object({
  status: SessionStatusSchema.optional(),
  projectId: z.string().uuid().optional(),
})
