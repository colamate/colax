/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** Hola 认证与账号的 Request/Response 约束。 */

export interface AuthState {
  readonly email: string
  readonly userId: string
  readonly accessToken: string
  readonly refreshToken: string
}

export interface AuthTokens {
  readonly accessToken: string
  readonly refreshToken: string
  readonly tokenType: string
  readonly expiresIn: number
}

export interface AuthResponse {
  readonly user: { readonly id: string; readonly email: string }
  readonly tokens: AuthTokens
}

export interface Account {
  readonly id: string
  readonly email: string
  readonly displayName: string
  readonly status: string
  readonly createdAt: string
}

export interface MeResponse {
  readonly user: Account
}
