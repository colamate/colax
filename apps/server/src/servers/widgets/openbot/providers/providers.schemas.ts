/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { z } from 'zod'

export const ProviderKindSchema = z.enum(['openai', 'anthropic', 'deepseek', 'custom'])

const optionalUrl = z
  .string()
  .trim()
  .max(512)
  .nullable()
  .optional()
  .refine((value) => value == null || value === '' || /^https?:\/\//.test(value), {
    message: 'baseUrl must start with http:// or https://',
  })

/** 供应商创建入参；`baseUrl` 允许空值，非空时必须是 HTTP(S) 地址。 */
export const CreateProviderSchema = z.object({
  kind: ProviderKindSchema,
  label: z.string().trim().min(1).max(128),
  baseUrl: optionalUrl,
  /** 只写字段：创建/更新时接受，接口永远不会回传。 */
  apiKey: z.string().max(4096).nullable().optional(),
  model: z.string().trim().max(128).nullable().optional(),
  contextWindow: z.number().int().positive().max(10_000_000).nullable().optional(),
  maxOutput: z.number().int().positive().max(10_000_000).nullable().optional(),
  reasoning: z.boolean().optional(),
  priority: z.number().int().min(-100).max(100).optional(),
  isDefault: z.boolean().optional(),
  enabled: z.boolean().optional(),
})

/** 供应商局部更新入参；至少需要一个字段。 */
export const UpdateProviderSchema = CreateProviderSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field is required' },
)

/** 连通性测试入参：显式连接参数，或指向已存供应商（服务端解密密钥）。 */
export const TestProviderSchema = z.object({
  kind: ProviderKindSchema.optional(),
  baseUrl: z.string().trim().max(512).nullable().optional(),
  apiKey: z.string().max(4096).nullable().optional(),
  providerId: z.string().uuid().nullable().optional(),
})
