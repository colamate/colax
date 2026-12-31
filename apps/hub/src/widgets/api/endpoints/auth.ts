/**
 * @name auth.ts
 * @description 用户身份与第三方登录渠道探测，供 Hub 顶栏与登录引导使用。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { apiFetch } from '../lib/http'
import type { HubUser } from '../lib/types'

/** 当前登录用户及角色资料。 */
export interface MeResponse {
  user: HubUser
  roles?: string[]
  permissions?: string[]
}

/** 第三方登录渠道状态。 */
export interface OAuthProvider {
  provider: string
  configured: boolean
  connected?: boolean
}

/** 读取当前用户资料；依赖 `colax.auth.v1` Cookie 对应的 Bearer。 */
export function getMe(): Promise<MeResponse> {
  return apiFetch<MeResponse>('/me', { auth: 'user' })
}

/** 查询可用的第三方登录渠道。 */
export function listOAuthProviders(): Promise<{ providers: OAuthProvider[] }> {
  return apiFetch<{ providers: OAuthProvider[] }>('/auth/oauth/providers', { auth: 'none' })
}
