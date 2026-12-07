/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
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
