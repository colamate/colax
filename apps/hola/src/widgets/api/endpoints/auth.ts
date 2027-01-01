/**
 * @name auth.ts
 * @description 认证、邮箱验证、OAuth 与账号接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type {
  AuthResponse,
  AuthState,
  AuthTokens,
  AuthUser,
  MeResponse,
  OAuthProviderId,
  OAuthProviderInfo,
  OAuthProvidersResponse,
  RegisterCodeResponse,
} from '@widget/api/interface/auth'
import { clearAuth, readAuth, writeAuth } from '@widget/api/lib/auth-session'
import { request } from '@widget/api/lib/client'
import { ApiError, rawCloud } from '@widget/api/lib/http'
import { platform } from '@widget/platform'

/** 把认证响应转换为本地登录态并落盘（Cookie + localStorage）。 */
export function toAuthState(user: AuthUser, tokens: AuthTokens): AuthState {
  const next: AuthState = {
    email: user.email,
    userId: user.id,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    ...(user.emailVerifiedAt === undefined ? {} : { emailVerifiedAt: user.emailVerifiedAt }),
  }
  writeAuth(next)
  return next
}

/**
 * 把 `/me` 顶层的 profile/oauth 合并进 user，供统一的用户中心组件读取。
 *
 * 服务端返回 `{ user, roles, permissions, profile, oauth }`，而设置分区只收到 `user`；
 * 这里做一次合并，避免各面板各自请求 `/me`。
 */
export function mergeMeResponse(body: MeResponse): MeResponse {
  return {
    ...body,
    user: {
      ...body.user,
      ...(body.profile !== undefined && body.user.profile === undefined
        ? { profile: body.profile }
        : {}),
      ...(body.oauth !== undefined && body.user.oauth === undefined ? { oauth: body.oauth } : {}),
    },
  }
}

/** 构造第三方登录授权入口；跳转由浏览器完成，不走 fetch。 */
export function oauthStartUrl(
  provider: OAuthProviderId,
  mode: 'login' | 'bind' = 'login',
  redirect = '/',
): string {
  // `app=hola` 让云端把一次性票据落回 Hola 而不是 ucenter 个人中心。
  const query = new URLSearchParams({ mode, redirect, app: 'hola' })
  return `${platform.cloudApiBase.replace(/\/+$/, '')}/auth/oauth/${provider}/start?${query.toString()}`
}

/** 判断是否为「邮箱未验证」拦截错误，供登录流程转入验证阶段。 */
export function isEmailNotVerified(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'EMAIL_NOT_VERIFIED'
}

/** 认证与账号接口。 */
export const authApi = {
  async login(email: string, password: string): Promise<AuthState> {
    const body = await rawCloud<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    return toAuthState(body.user, body.tokens)
  },

  /** 向邮箱发送 6 位注册验证码；此时不创建账号。 */
  sendRegisterCode(email: string): Promise<RegisterCodeResponse> {
    return rawCloud<RegisterCodeResponse>('/auth/email/code', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },

  /** 携带用户名、邮箱、密码与最新 6 位验证码注册；成功后直接写入登录态。 */
  async register(
    email: string,
    password: string,
    displayName?: string,
    code?: string,
  ): Promise<AuthState> {
    const body = await rawCloud<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        ...(displayName === undefined || displayName === '' ? {} : { displayName }),
        ...(code === undefined || code === '' ? {} : { code }),
      }),
    })
    return toAuthState(body.user, body.tokens)
  },

  /** 提交 6 位验证码或验证链接 token，成功后自动登录。 */
  async verifyEmail(email: string, code?: string, token?: string): Promise<AuthState> {
    const body = await rawCloud<AuthResponse>('/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({
        email,
        ...(code === undefined || code === '' ? {} : { code }),
        ...(token === undefined || token === '' ? {} : { token }),
      }),
    })
    return toAuthState(body.user, body.tokens)
  },

  /** 重发邮箱验证码；服务端限制 60 秒冷却、每小时 5 次。 */
  async resendVerification(email: string): Promise<void> {
    await rawCloud<void>('/auth/email/resend', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },

  /** 查询 Google / GitHub 登录可用性。 */
  async oauthProviders(): Promise<readonly OAuthProviderInfo[]> {
    const body = await rawCloud<OAuthProvidersResponse>('/auth/oauth/providers', {
      method: 'GET',
    })
    return body.providers
  },

  /** OAuth 回调落地页用一次性票据换取登录态。 */
  async consumeOAuthTicket(ticket: string): Promise<AuthState> {
    const body = await rawCloud<AuthResponse>('/auth/oauth/ticket', {
      method: 'POST',
      body: JSON.stringify({ ticket }),
    })
    return toAuthState(body.user, body.tokens)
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

  async me(): Promise<MeResponse> {
    return mergeMeResponse(await request<MeResponse>('/me'))
  },
}
