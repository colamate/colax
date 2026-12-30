/**
 * @name me.ts
 * @description 当前账号与个人中心资料的业务接口定义。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { apiFetch } from '../lib/http'
import type { OAuthProvider, PublicAccount } from './auth'
import type { EducationInput, WorkExperienceInput } from '../lib/validation'

export interface OAuthBinding {
  provider: OAuthProvider
  connected: boolean
  email: string | null
  connectedAt: string | null
}

export interface UserProfile {
  displayName: string
  githubUrl: string | null
  country: string | null
  workExperience: WorkExperienceInput[]
  education: EducationInput[]
  bio: string | null
}

export interface MeResponse extends PublicAccount {
  roles: string[]
  permissions: string[]
  profile: UserProfile
  oauth: OAuthBinding[]
}

interface RawMeResponse {
  user?: PublicAccount
  roles: string[]
  permissions: string[]
  profile: UserProfile
  oauth: OAuthBinding[]
}

/** 读取当前账号、结构化资料与第三方绑定状态；Server 的账号字段位于 `user` 子对象。 */
export async function getMe(): Promise<MeResponse> {
  const raw = await apiFetch<RawMeResponse & Partial<MeResponse>>('/me')
  if (raw.user === undefined) return raw as MeResponse
  return {
    ...raw.user,
    roles: raw.roles,
    permissions: raw.permissions,
    profile: raw.profile,
    oauth: raw.oauth,
  }
}

/** 更新个人资料；邮箱仅能走换邮箱校验流程。 */
export function updateProfile(input: {
  displayName: string
  githubUrl: string
  country: string
  bio: string
  workExperience: WorkExperienceInput[]
  education: EducationInput[]
}): Promise<{ profile: UserProfile; oauth: OAuthBinding[] }> {
  return apiFetch<{ profile: UserProfile; oauth: OAuthBinding[] }>('/me/profile', {
    method: 'PATCH',
    body: input,
  })
}
