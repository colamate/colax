/**
 * @name oauth.provider.ts
 * @description Google / GitHub OAuth2 授权地址与用户资料读取（Web Fetch，Node 与 Workers 同构）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { AppError, badRequest } from '@common/libs/app-error.js'
import { env } from '@common/libs/env.js'

export type OAuthProvider = 'google' | 'github'

export interface OAuthProfile {
  provider: OAuthProvider
  providerUserId: string
  email: string
  emailVerified: boolean
  displayName: string
  avatarUrl: string | null
}

export const OAUTH_PROVIDERS: readonly OAuthProvider[] = ['google', 'github']

/** 规范化小写邮箱；避免大小写差异造成重复账号。 */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

/** 判断指定 provider 是否已配置 Client ID/Secret。 */
export function isOAuthConfigured(provider: OAuthProvider): boolean {
  if (provider === 'google') {
    return env.GOOGLE_CLIENT_ID !== '' && env.GOOGLE_CLIENT_SECRET !== ''
  }
  return env.GITHUB_CLIENT_ID !== '' && env.GITHUB_CLIENT_SECRET !== ''
}

/** OAuth 回调地址，默认与 APP_PUBLIC_URL 同源，可由 OAUTH_PUBLIC_BASE_URL 覆盖。 */
export function oauthCallbackUrl(provider: OAuthProvider): string {
  const base = (env.OAUTH_PUBLIC_BASE_URL || env.APP_PUBLIC_URL || 'http://127.0.0.1:3000').replace(
    /\/+$/,
    '',
  )
  return `${base}/auth/oauth/${provider}/callback`
}

/**
 * 构造第三方授权页地址。
 *
 * @param provider google 或 github
 * @param state 经过 HMAC 签名的防 CSRF state
 * @returns 浏览器应重定向到的授权 URL
 */
export function buildAuthorizeUrl(provider: OAuthProvider, state: string): string {
  const redirectUri = oauthCallbackUrl(provider)
  const url = new URL(
    provider === 'google'
      ? 'https://accounts.google.com/o/oauth2/v2/auth'
      : 'https://github.com/login/oauth/authorize',
  )
  url.searchParams.set(
    'client_id',
    provider === 'google' ? env.GOOGLE_CLIENT_ID : env.GITHUB_CLIENT_ID,
  )
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('state', state)
  if (provider === 'google') {
    url.searchParams.set('response_type', 'code')
    url.searchParams.set('scope', 'openid email profile')
    url.searchParams.set('access_type', 'online')
    url.searchParams.set('prompt', 'select_account')
  } else {
    url.searchParams.set('scope', 'read:user user:email')
  }
  return url.toString()
}

/** 统一请求第三方 OAuth 端点：网络不可达（超时/连接失败）转为稳定的 502 错误，避免裸 500。 */
async function providerFetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init)
  } catch {
    throw new AppError(
      502,
      'OAUTH_EXCHANGE_FAILED',
      'Unable to reach OAuth provider; check network or proxy settings',
    )
  }
}

interface GoogleTokenResponse {
  access_token?: string
}
interface GoogleUserInfo {
  sub?: string
  email?: string
  email_verified?: boolean
  name?: string
  picture?: string
}

async function fetchGoogleProfile(code: string): Promise<OAuthProfile> {
  const tokenResponse = await providerFetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: oauthCallbackUrl('google'),
      grant_type: 'authorization_code',
    }),
  })
  if (!tokenResponse.ok) throw badRequest('Google token exchange failed', 'OAUTH_EXCHANGE_FAILED')
  const token = (await tokenResponse.json()) as GoogleTokenResponse
  if (!token.access_token) throw badRequest('Google token exchange failed', 'OAUTH_EXCHANGE_FAILED')

  const infoResponse = await providerFetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { authorization: `Bearer ${token.access_token}` },
  })
  if (!infoResponse.ok) throw badRequest('Google profile fetch failed', 'OAUTH_EXCHANGE_FAILED')
  const info = (await infoResponse.json()) as GoogleUserInfo
  if (!info.sub || !info.email) {
    throw badRequest('Google profile is incomplete', 'OAUTH_EMAIL_UNVERIFIED')
  }
  return {
    provider: 'google',
    providerUserId: info.sub,
    email: normalizeEmail(info.email),
    emailVerified: info.email_verified === true,
    displayName: (info.name ?? '').trim() || info.email.split('@')[0] || 'Google user',
    avatarUrl: info.picture ?? null,
  }
}

interface GithubTokenResponse {
  access_token?: string
}
interface GithubUser {
  id?: number
  login?: string
  email?: string | null
  name?: string | null
  avatar_url?: string | null
}
interface GithubEmail {
  email?: string
  primary?: boolean
  verified?: boolean
}

async function fetchGithubProfile(code: string): Promise<OAuthProfile> {
  const tokenResponse = await providerFetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({
      code,
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      redirect_uri: oauthCallbackUrl('github'),
    }),
  })
  if (!tokenResponse.ok) throw badRequest('GitHub token exchange failed', 'OAUTH_EXCHANGE_FAILED')
  const token = (await tokenResponse.json()) as GithubTokenResponse
  if (!token.access_token) throw badRequest('GitHub token exchange failed', 'OAUTH_EXCHANGE_FAILED')

  const headers = {
    authorization: `Bearer ${token.access_token}`,
    accept: 'application/vnd.github+json',
    'user-agent': 'colax-hola',
  }
  const userResponse = await providerFetch('https://api.github.com/user', { headers })
  if (!userResponse.ok) throw badRequest('GitHub profile fetch failed', 'OAUTH_EXCHANGE_FAILED')
  const user = (await userResponse.json()) as GithubUser
  if (user.id === undefined || (!user.email && !user.login)) {
    throw badRequest('GitHub profile is incomplete', 'OAUTH_EXCHANGE_FAILED')
  }

  // GitHub /user 的 email 字段不携带验证状态，需以 /user/emails 的 primary+verified 为准。
  let email = user.email ?? ''
  let emailVerified = false
  const emailsResponse = await providerFetch('https://api.github.com/user/emails', { headers })
  if (emailsResponse.ok) {
    const emails = (await emailsResponse.json()) as GithubEmail[]
    const primary = emails.find((item) => item.primary === true && item.verified === true)
    if (primary?.email) {
      email = primary.email
      emailVerified = true
    }
  }

  return {
    provider: 'github',
    providerUserId: String(user.id),
    email: normalizeEmail(email),
    emailVerified,
    displayName: (user.name ?? '').trim() || user.login || 'GitHub user',
    avatarUrl: user.avatar_url ?? null,
  }
}

/**
 * 用授权码换取第三方身份资料；邮箱未验证时拒绝继续登录。
 *
 * @param provider google 或 github
 * @param code OAuth 回调中的一次性授权码
 * @returns 规范化的第三方身份资料
 */
export async function exchangeOAuthProfile(
  provider: OAuthProvider,
  code: string,
): Promise<OAuthProfile> {
  if (!isOAuthConfigured(provider)) {
    throw badRequest('OAuth provider is not configured', 'OAUTH_PROVIDER_DISABLED')
  }
  const profile =
    provider === 'google' ? await fetchGoogleProfile(code) : await fetchGithubProfile(code)
  if (!profile.emailVerified || profile.email === '') {
    throw badRequest('OAuth email is not verified', 'OAUTH_EMAIL_UNVERIFIED')
  }
  return profile
}
