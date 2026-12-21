/**
 * @name providers.schemas.ts
 * @description 服务端环境变量名：无存储密钥时从该变量读密钥（上游“留空用环境认证”）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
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

/** 服务端环境变量名：无存储密钥时从该变量读密钥（上游“留空用环境认证”）。 */
export const ProviderApiKeyEnvSchema = z
  .string()
  .trim()
  .max(128)
  .nullable()
  .optional()
  .refine((value) => value == null || value === '' || /^[A-Z][A-Z0-9_]*$/.test(value), {
    message: 'apiKeyEnv must look like OPENAI_API_KEY',
  })

/**
 * 路由级接线兼容开关：上游 `PiAiCompatProfile` 的常用子集。
 * 未知键一律拒绝，避免拼错开关名导致静默无效。
 */
export const ProviderCompatSchema = z
  .object({
    maxTokensField: z.enum(['max_tokens', 'max_completion_tokens']).optional(),
    supportsDeveloperRole: z.boolean().optional(),
    thinkingFormat: z.string().trim().min(1).max(64).optional(),
  })
  .strict()
  .nullable()
  .optional()
  .refine((value) => value == null || Object.keys(value).length > 0, {
    message: 'compat must name at least one switch',
  })

/** 模型支持的输入类型；会话选择器据此过滤附件能力。 */
export const ModelModalitySchema = z.enum(['text', 'image', 'video', 'audio'])

/** 单模型容量覆盖；字符串形式只带 id（兼容旧客户端）。 */
export const ProviderModelEntrySchema = z.object({
  model: z.string().trim().min(1).max(128),
  contextWindow: z.number().int().positive().max(10_000_000).nullable().optional(),
  maxOutput: z.number().int().positive().max(10_000_000).nullable().optional(),
  /** 输入价格（USD / 百万 tokens）；0 表示免费，null 表示未设置。 */
  inputPrice: z.number().min(0).max(10_000).nullable().optional(),
  /** 输出价格（USD / 百万 tokens）；0 表示免费，null 表示未设置。 */
  outputPrice: z.number().min(0).max(10_000).nullable().optional(),
  /** 是否允许会话选择该模型；默认 true。 */
  enabled: z.boolean().optional(),
  /** 支持的输入类型；省略时按文本处理。 */
  modalities: z.array(ModelModalitySchema).max(4).optional(),
})

/** 模型目录：去重保序在服务层做，这里只做形状与上限校验。 */
export const ProviderModelsSchema = z
  .array(z.union([z.string().trim().min(1).max(128), ProviderModelEntrySchema]))
  .max(50)
  .optional()

/** 建档来源的厂商目录 id；手动填写为 null，只用于展示回填。 */
export const ProviderVendorIdSchema = z.string().trim().min(1).max(64).nullable().optional()

/** 供应商创建入参；`baseUrl` 允许空值，非空时必须是 HTTP(S) 地址。 */
export const CreateProviderSchema = z.object({
  kind: ProviderKindSchema,
  label: z.string().trim().min(1).max(128),
  baseUrl: optionalUrl,
  /** 只写字段：创建/更新时接受，接口永远不会回传。 */
  apiKey: z.string().max(4096).nullable().optional(),
  /** 无存储密钥时从该服务端环境变量读密钥，留空则只用存储密钥。 */
  apiKeyEnv: ProviderApiKeyEnvSchema,
  /** 路由级接线兼容开关，写入 SDK patch 的 `compat` 段。 */
  compat: ProviderCompatSchema,
  /** 建档来源的厂商目录 id；手动填写为 null。 */
  vendorId: ProviderVendorIdSchema,
  model: z.string().trim().max(128).nullable().optional(),
  /** 模型目录；缺省时用默认模型种子一条，默认模型恒在首位。 */
  models: ProviderModelsSchema,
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
