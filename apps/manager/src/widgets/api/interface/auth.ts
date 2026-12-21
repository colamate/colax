/**
 * @name auth.ts
 * @description 管理端认证相关的 Request/Response 约束。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 管理端认证相关的 Request/Response 约束。 */

export interface ManagerAccount {
  id: string
  email: string
  displayName: string
  status: string
  avatarUrl: string | null
  createdAt: string
}

export interface AuthTokens {
  accessToken: string
  refreshToken: string
  tokenType: string
  expiresIn: number
}

export interface LoginResponse {
  manager: ManagerAccount
  tokens: AuthTokens
}

export interface MeResponse {
  manager: ManagerAccount
  roles: string[]
  permissions: string[]
}
