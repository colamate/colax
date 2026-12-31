/**
 * @name auth.ts
 * @description 认证、邮箱校验与第三方绑定的业务接口定义。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { apiFetch, API_BASE } from '../lib/http'

export type OAuthProvider = 'google' | 'github'

export interface PublicAccount {
  id: string
  email: string
  displayName: string
  status: string
  createdAt: string
  avatarUrl?: string | null
  emailVerifiedAt: string | null
}

export interface AuthTokens {
  accessToken: string
  refreshToken: string
  tokenType: 'Bearer'
  expiresIn: number
}

export interface AuthResult {
  user: PublicAccount
  tokens: AuthTokens
}

export interface RegisterCodeResult {
  verification: {
    email: string
    expiresIn: number
    channel: string
    delivery?: 'console' | 'smtp' | 'resend' | 'webhook'
  }
}

export type RegisterResult = AuthResult

export interface OAuthProviderStatus {
  provider: OAuthProvider
  configured: boolean
  connected: boolean
}

/** 邮箱密码登录；未验证邮箱会返回 403 EMAIL_NOT_VERIFIED。 */
export function login(email: string, password: string): Promise<AuthResult> {
  return apiFetch<AuthResult>('/auth/login', {
    method: 'POST',
    body: { email, password },
    auth: false,
  })
}

/** 发送 6 位注册验证码；此时不创建账号。 */
export function sendRegisterCode(email: string): Promise<RegisterCodeResult> {
  return apiFetch<RegisterCodeResult>('/auth/email/code', {
    method: 'POST',
    body: { email },
    auth: false,
  })
}

/** 携带用户名、邮箱、密码与最新 6 位验证码注册；成功即签发登录态。 */
export function register(input: {
  email: string
  password: string
  displayName?: string
  username?: string
  code: string
}): Promise<RegisterResult> {
  return apiFetch<RegisterResult>('/auth/register', {
    method: 'POST',
    body: input,
    auth: false,
  })
}

/** 使用 6 位验证码或邮件链接 token 验证注册邮箱，成功自动登录。 */
export function verifyEmail(input: {
  email: string
  code?: string
  token?: string
}): Promise<AuthResult> {
  return apiFetch<AuthResult>('/auth/email/verify', {
    method: 'POST',
    body: input,
    auth: false,
  })
}

/** 重发注册验证邮件；受 60 秒冷却与每小时 5 次限制。 */
export function resendVerification(email: string): Promise<void> {
  return apiFetch<void>('/auth/email/resend', {
    method: 'POST',
    body: { email },
    auth: false,
  })
}

/** 申请更换邮箱；向新邮箱发送验证码，旧邮箱保持可登录。 */
export function requestEmailChange(newEmail: string): Promise<void> {
  return apiFetch<void>('/auth/email/change-request', {
    method: 'POST',
    body: { newEmail },
  })
}

/** 使用新邮箱收到的验证码或链接 token 确认换邮箱。 */
export function confirmEmailChange(input: {
  newEmail: string
  code?: string
  token?: string
}): Promise<{ user: PublicAccount }> {
  return apiFetch<{ user: PublicAccount }>('/auth/email/change-confirm', {
    method: 'POST',
    body: input,
  })
}

/** 查询 Google / GitHub 的配置与绑定状态。 */
export function listOAuthProviders(): Promise<{ providers: OAuthProviderStatus[] }> {
  return apiFetch<{ providers: OAuthProviderStatus[] }>('/auth/oauth/providers', {
    auth: false,
  })
}

/** 构造第三方授权跳转地址；浏览器需直接导航以携带登录态 Cookie。 */
export function oauthStartUrl(
  provider: OAuthProvider,
  mode: 'login' | 'bind',
  redirect: string,
): string {
  const query = new URLSearchParams({ mode, redirect })
  return `${API_BASE}/auth/oauth/${provider}/start?${query.toString()}`
}

/** 用一次性票据换取登录态。 */
export function consumeOAuthTicket(ticket: string): Promise<AuthResult> {
  return apiFetch<AuthResult>('/auth/oauth/ticket', {
    method: 'POST',
    body: { ticket },
    auth: false,
  })
}

/** 解绑第三方账号；最后一种登录方式会被后端拒绝。 */
export function unbindOAuth(provider: OAuthProvider): Promise<void> {
  return apiFetch<void>(`/auth/oauth/${provider}`, { method: 'DELETE' })
}

/** 退出登录并撤销 refresh token。 */
export function logout(refreshToken: string): Promise<void> {
  return apiFetch<void>('/auth/logout', {
    method: 'POST',
    body: { refreshToken },
    auth: false,
  })
}
