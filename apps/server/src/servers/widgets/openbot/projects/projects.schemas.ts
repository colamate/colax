/**
 * @name projects.schemas.ts
 * @description Server servers/widgets/openbot/projects/projects.schemas.ts 的数据结构校验定义
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { z } from 'zod'

import { AbsolutePathSchema } from '@widget/openbot/shared.js'

export const ProjectStatusSchema = z.enum(['active', 'archived'])

export const CreateProjectSchema = z.object({
  name: z.string().trim().min(1).max(128),
  path: AbsolutePathSchema,
  description: z.string().trim().max(255).optional(),
  status: ProjectStatusSchema.optional(),
})

export const UpdateProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(128).optional(),
    path: AbsolutePathSchema.optional(),
    description: z.string().trim().max(255).nullable().optional(),
    status: ProjectStatusSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })
