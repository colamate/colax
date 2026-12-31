/**
 * @name hub.schemas.ts
 * @description Hub 目录、安装、审核、需求与场景模版的 zod 输入契约。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { z } from 'zod'

export const HUB_KINDS = ['agent', 'skill', 'mcp', 'template'] as const
export const HUB_CATEGORIES = [
  'general',
  'development',
  'office',
  'study',
  'entertainment',
  'data',
  'integration',
] as const
export const HUB_SURFACES = ['cloud', 'desktop', 'both'] as const
export const HUB_STATUSES = [
  'draft',
  'pending_review',
  'published',
  'rejected',
  'deprecated',
] as const
export const HUB_REQUIREMENT_STATUSES = [
  'open',
  'triaged',
  'planned',
  'in_progress',
  'released',
  'declined',
] as const
export const HUB_PRIORITIES = ['p0', 'p1', 'p2', 'p3'] as const
export const HUB_MODULES = [
  'hola',
  'hub',
  'auth',
  'ucenter',
  'manager',
  'website',
  'desktop',
] as const
export const HOLA_SCENES = ['dev', 'work', 'study', 'fun'] as const

const ManifestSchema = z.record(z.string(), z.unknown())
const NameSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9._-]{1,63}$/, '名称仅支持小写字母、数字、点、下划线与连字符，长度 2-64')
const VersionSchema = z
  .string()
  .trim()
  .regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/, '版本号必须符合语义化 x.y.z')
const CommentSchema = z.string().trim().min(1).max(1000)
const PrdRefSchema = z
  .string()
  .trim()
  .regex(/^docs\/prd\/v\d+\.\d+\.\d+_[^/]+\.md$/, 'PRD 路径需匹配 docs/prd/v<semver>_*.md')
  .nullable()
  .optional()

export const HubAssetQuerySchema = z.object({
  kind: z.enum(HUB_KINDS).optional(),
  q: z.string().trim().max(100).optional(),
  category: z.enum(HUB_CATEGORIES).optional(),
  tag: z.string().trim().max(24).optional(),
  surface: z.enum(HUB_SURFACES).optional(),
  sort: z.enum(['updated', 'installs', 'name']).default('updated'),
  mine: z.enum(['0', '1']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
})

export const CreateHubAssetSchema = z.object({
  kind: z.enum(HUB_KINDS),
  name: NameSchema,
  displayName: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).default(''),
  category: z.enum(HUB_CATEGORIES).default('general'),
  tags: z.array(z.string().trim().min(1).max(24)).max(8).default([]),
  version: VersionSchema.default('1.0.0'),
  manifest: ManifestSchema,
  sourceUrl: z.string().trim().max(2048).nullable().optional(),
  surface: z.enum(HUB_SURFACES).default('both'),
  changelog: z.string().trim().max(1000).nullable().optional(),
})

export const UpdateHubAssetSchema = z
  .object({
    displayName: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(500).optional(),
    category: z.enum(HUB_CATEGORIES).optional(),
    tags: z.array(z.string().trim().min(1).max(24)).max(8).optional(),
    sourceUrl: z.string().trim().max(2048).nullable().optional(),
    surface: z.enum(HUB_SURFACES).optional(),
    version: VersionSchema.optional(),
    manifest: ManifestSchema.optional(),
    changelog: z.string().trim().max(1000).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: '至少提供一个更新字段' })

export const InstallHubAssetSchema = z
  .object({
    secrets: z
      .object({
        env: z.record(z.string(), z.string()).optional(),
        headers: z.record(z.string(), z.string()).optional(),
      })
      .optional(),
    strategy: z.enum(['keep_local', 'overwrite']).default('keep_local'),
  })
  .default({ strategy: 'keep_local' })

export const ReviewHubAssetSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  comment: CommentSchema.optional(),
  verificationLevel: z.enum(['official', 'verified', 'experimental']).optional(),
})

export const HubRequirementQuerySchema = z.object({
  platform: z.enum(['hola', 'hub']).optional(),
  status: z.enum(HUB_REQUIREMENT_STATUSES).optional(),
  priority: z.enum(HUB_PRIORITIES).optional(),
  module: z.enum(HUB_MODULES).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
})

export const CreateHubRequirementSchema = z.object({
  platform: z.enum(['hola', 'hub']),
  module: z.enum(HUB_MODULES),
  title: z.string().trim().min(4).max(120),
  description: z.string().trim().min(1).max(4000),
  priority: z.enum(HUB_PRIORITIES).default('p2'),
})

export const UpdateHubRequirementSchema = z
  .object({
    status: z.enum(HUB_REQUIREMENT_STATUSES).optional(),
    priority: z.enum(HUB_PRIORITIES).optional(),
    module: z.enum(HUB_MODULES).optional(),
    assigneeId: z.string().trim().max(36).nullable().optional(),
    prdRef: PrdRefSchema,
    reason: CommentSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: '至少提供一个更新字段' })

export const CreateHubCommentSchema = z.object({
  body: CommentSchema,
})

export const HubTemplateQuerySchema = z.object({
  scene: z.enum(HOLA_SCENES).optional(),
})

export const CreateHubTemplateSchema = z.object({
  scene: z.enum(HOLA_SCENES),
  name: z.string().trim().min(1).max(128),
  description: z.string().trim().max(500).default(''),
  manifest: ManifestSchema.default({}),
  prompt: z.string().trim().min(1).max(8000),
  variables: z.array(z.string().trim().min(1).max(64)).max(12).default([]),
  recommendedModel: z.string().trim().max(128).nullable().optional(),
  assetRefs: z.array(NameSchema).max(12).default([]),
  permissionPreset: z.string().trim().max(32).nullable().optional(),
})

export const UpdateHubTemplateSchema = CreateHubTemplateSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: '至少提供一个更新字段' },
)

export const StartHubTemplateSchema = z.object({
  variables: z.record(z.string(), z.string()).default({}),
  title: z.string().trim().max(120).optional(),
})
