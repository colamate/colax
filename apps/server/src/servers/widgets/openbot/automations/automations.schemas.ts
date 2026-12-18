/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { z } from 'zod'

export const CreateAutomationSchema = z.object({
  title: z.string().trim().min(1).max(255),
  prompt: z.string().trim().min(1).max(20_000),
  intervalMinutes: z.number().int().min(1).max(43_200),
  enabled: z.boolean().optional(),
})

export const UpdateAutomationSchema = z
  .object({
    title: z.string().trim().min(1).max(255).optional(),
    prompt: z.string().trim().min(1).max(20_000).optional(),
    intervalMinutes: z.number().int().min(1).max(43_200).optional(),
    enabled: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })
