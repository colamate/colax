/**
 * @name profile.service.ts
 * @description 用户个人中心资料与第三方绑定状态的读写与校验。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { eq } from 'drizzle-orm'
import { z } from 'zod'

import { db } from '@common/database/client.js'
import { oauthIdentities, users } from '@common/database/schema.js'
import { notFound } from '@common/libs/app-error.js'

export const WorkExperienceSchema = z.object({
  company: z.string().trim().min(1).max(120),
  role: z.string().trim().min(1).max(120),
  startDate: z.string().trim().max(32).optional().default(''),
  endDate: z.string().trim().max(32).optional().default(''),
  description: z.string().trim().max(1000).optional().default(''),
})

export const EducationSchema = z.object({
  school: z.string().trim().min(1).max(120),
  degree: z.string().trim().max(80).optional().default(''),
  major: z.string().trim().max(120).optional().default(''),
  startDate: z.string().trim().max(32).optional().default(''),
  endDate: z.string().trim().max(32).optional().default(''),
  description: z.string().trim().max(1000).optional().default(''),
})

/** GitHub 主页地址仅允许 https://github.com/<用户名>，避免任意外链注入。 */
export const GithubUrlSchema = z
  .string()
  .trim()
  .max(512)
  .refine((value) => value === '' || /^https:\/\/github\.com\/[A-Za-z0-9-]+(?:\/)?$/.test(value), {
    message: 'GitHub URL must be https://github.com/<username>',
  })
  .transform((value) => (value === '' ? null : value.replace(/\/+$/, '')))

export const ProfileUpdateSchema = z.object({
  displayName: z.string().trim().min(1).max(64).optional(),
  githubUrl: GithubUrlSchema.optional(),
  country: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((value) => (value === undefined ? undefined : value === '' ? null : value)),
  workExperience: z.array(WorkExperienceSchema).max(30).optional(),
  education: z.array(EducationSchema).max(30).optional(),
  bio: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .transform((value) => (value === undefined ? undefined : value === '' ? null : value)),
})

export type WorkExperience = z.infer<typeof WorkExperienceSchema>
export type Education = z.infer<typeof EducationSchema>
export type ProfileUpdate = z.infer<typeof ProfileUpdateSchema>

export interface UserProfile {
  displayName: string
  githubUrl: string | null
  country: string | null
  workExperience: WorkExperience[]
  education: Education[]
  bio: string | null
}

export type OAuthProvider = 'google' | 'github'

export interface OAuthBinding {
  provider: OAuthProvider
  connected: boolean
  email: string | null
  connectedAt: string | null
}

interface ProfileRow {
  displayName: string
  githubUrl?: string | null
  country?: string | null
  workExperience?: string | null
  education?: string | null
  bio?: string | null
}

function parseJsonArray<T>(raw: string | null | undefined): T[] {
  if (raw === null || raw === undefined || raw === '') return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

/** 将数据库行转换为个人中心结构化资料。 */
export function toUserProfile(row: ProfileRow): UserProfile {
  return {
    displayName: row.displayName,
    githubUrl: row.githubUrl ?? null,
    country: row.country ?? null,
    workExperience: parseJsonArray<WorkExperience>(row.workExperience),
    education: parseJsonArray<Education>(row.education),
    bio: row.bio ?? null,
  }
}

/**
 * 读取用户的个人资料与第三方绑定状态。
 *
 * @param userId 产品用户 ID
 * @returns 结构化资料与 google/github 绑定状态
 * @throws 用户不存在时抛出 404
 */
export async function getUserProfile(
  userId: string,
): Promise<{ profile: UserProfile; oauth: OAuthBinding[] }> {
  const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  if (!row) throw notFound('Account no longer exists', 'ACCOUNT_MISSING')

  const identities = await db
    .select()
    .from(oauthIdentities)
    .where(eq(oauthIdentities.userId, userId))

  const bindings: OAuthBinding[] = (['google', 'github'] as const).map((provider) => {
    const found = identities.find((item) => item.provider === provider)
    return {
      provider,
      connected: found !== undefined,
      email: found?.email ?? null,
      connectedAt: found?.createdAt ? new Date(found.createdAt).toISOString() : null,
    }
  })

  return { profile: toUserProfile(row), oauth: bindings }
}

/**
 * 更新个人资料；邮箱与校验状态不在此接口修改，必须走邮箱验证闭环。
 *
 * @param userId 产品用户 ID
 * @param input 已通过 `ProfileUpdateSchema` 校验的字段
 * @returns 更新后的资料与绑定状态
 */
export async function updateUserProfile(
  userId: string,
  input: ProfileUpdate,
): Promise<{ profile: UserProfile; oauth: OAuthBinding[] }> {
  const update: Partial<typeof users.$inferInsert> = {}
  if (input.displayName !== undefined) update.displayName = input.displayName
  if (input.githubUrl !== undefined) update.githubUrl = input.githubUrl
  if (input.country !== undefined) update.country = input.country
  if (input.workExperience !== undefined) {
    update.workExperience = JSON.stringify(input.workExperience)
  }
  if (input.education !== undefined) update.education = JSON.stringify(input.education)
  if (input.bio !== undefined) update.bio = input.bio

  if (Object.keys(update).length > 0) {
    await db.update(users).set(update).where(eq(users.id, userId))
  }
  return getUserProfile(userId)
}
