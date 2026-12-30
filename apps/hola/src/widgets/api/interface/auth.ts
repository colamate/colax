/**
 * @name auth.ts
 * @description Hola 认证与账号的 Request/Response 约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** Hola 认证与账号的 Request/Response 约束。 */

export type OAuthProviderId = 'google' | 'github'

export interface AuthState {
  readonly email: string
  readonly userId: string
  readonly accessToken: string
  readonly refreshToken: string
  readonly emailVerifiedAt?: string | null
}

export interface AuthTokens {
  readonly accessToken: string
  readonly refreshToken: string
  readonly tokenType: string
  readonly expiresIn: number
}

export interface AuthUser {
  readonly id: string
  readonly email: string
  readonly displayName?: string
  readonly emailVerifiedAt?: string | null
}

export interface AuthResponse {
  readonly user: AuthUser
  readonly tokens: AuthTokens
}

/** 发送注册验证码的响应。 */
export interface RegisterCodeResponse {
  readonly verification: {
    readonly email: string
    readonly expiresIn: number
    readonly channel: 'code'
    /** console 表示开发日志投递，其余为真实邮件渠道。 */
    readonly delivery?: 'console' | 'smtp' | 'resend' | 'webhook'
  }
}

export interface OAuthProviderInfo {
  readonly provider: OAuthProviderId
  readonly configured: boolean
  readonly connected: boolean
}

export interface OAuthProvidersResponse {
  readonly providers: readonly OAuthProviderInfo[]
}

export interface OAuthBinding {
  readonly provider: OAuthProviderId
  readonly connected: boolean
  readonly email: string | null
  readonly connectedAt: string | null
}

export interface UserProfile {
  readonly displayName: string
  readonly githubUrl: string | null
  readonly country: string | null
  readonly workExperience: readonly {
    readonly company: string
    readonly role: string
    readonly startDate?: string
    readonly endDate?: string
    readonly description?: string
  }[]
  readonly education: readonly {
    readonly school: string
    readonly degree?: string
    readonly major?: string
    readonly startDate?: string
    readonly endDate?: string
    readonly description?: string
  }[]
  readonly bio: string | null
}

export interface Account {
  readonly id: string
  readonly email: string
  readonly displayName: string
  readonly status: string
  readonly createdAt: string
  readonly avatarUrl?: string | null
  readonly emailVerifiedAt?: string | null
  readonly profile?: UserProfile
  readonly oauth?: readonly OAuthBinding[]
}

export interface MeResponse {
  readonly user: Account
  readonly roles?: readonly string[]
  readonly permissions?: readonly string[]
  readonly profile?: UserProfile
  readonly oauth?: readonly OAuthBinding[]
}
