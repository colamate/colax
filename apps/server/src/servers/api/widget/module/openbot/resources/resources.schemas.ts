/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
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
