/**
 * @name auth.ts
 * @description 认证与账号接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { AuthResponse, AuthState, MeResponse } from '@widget/api/interface/auth'
import { clearAuth, readAuth, writeAuth } from '@widget/api/lib/auth-session'
import { request } from '@widget/api/lib/client'
import { rawCloud } from '@widget/api/lib/http'

/** 认证与账号接口。 */
export const authApi = {
  async login(email: string, password: string): Promise<AuthState> {
    const body = await rawCloud<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    const next: AuthState = {
      email: body.user.email,
      userId: body.user.id,
      accessToken: body.tokens.accessToken,
      refreshToken: body.tokens.refreshToken,
    }
    writeAuth(next)
    return next
  },

  async register(email: string, password: string, displayName?: string): Promise<AuthState> {
    const body = await rawCloud<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        ...(displayName === undefined || displayName === '' ? {} : { displayName }),
      }),
    })
    const next: AuthState = {
      email: body.user.email,
      userId: body.user.id,
      accessToken: body.tokens.accessToken,
      refreshToken: body.tokens.refreshToken,
    }
    writeAuth(next)
    return next
  },

  async logout(): Promise<void> {
    const auth = readAuth()
    if (auth !== undefined) {
      try {
        await rawCloud<void>('/auth/logout', {
          method: 'POST',
          body: JSON.stringify({ refreshToken: auth.refreshToken }),
        })
      } catch {
        // 服务端撤销失败不能阻断本地退出。
      }
    }
    clearAuth()
  },

  me(): Promise<MeResponse> {
    return request<MeResponse>('/me')
  },
}
