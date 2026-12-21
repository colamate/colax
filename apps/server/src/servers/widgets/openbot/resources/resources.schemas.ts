/**
 * @name resources.schemas.ts
 * @description Server servers/widgets/openbot/resources/resources.schemas.ts 的数据结构校验定义
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { z } from 'zod'

export const ResourceKindSchema = z.enum(['file', 'link', 'note'])

export const CreateResourceSchema = z.object({
  name: z.string().trim().min(1).max(128),
  kind: ResourceKindSchema.optional(),
  location: z.string().trim().min(1).max(1024),
  description: z.string().trim().max(255).optional(),
  projectId: z.string().uuid().nullable().optional(),
})

export const UpdateResourceSchema = z
  .object({
    name: z.string().trim().min(1).max(128).optional(),
    kind: ResourceKindSchema.optional(),
    location: z.string().trim().min(1).max(1024).optional(),
    description: z.string().trim().max(255).nullable().optional(),
    projectId: z.string().uuid().nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })

export const ListResourcesQuerySchema = z.object({
  kind: ResourceKindSchema.optional(),
  projectId: z.string().uuid().optional(),
})
