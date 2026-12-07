/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { LoginResponse, MeResponse } from '../interface/auth'
import { request } from '../lib/http'

/** 管理端认证接口。 */
export const authApi = {
  async login(email: string, password: string): Promise<LoginResponse> {
    return request<LoginResponse>('/manager/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
  },

  async me(token: string): Promise<MeResponse> {
    return request<MeResponse>('/manager/me', { method: 'GET' }, token)
  },

  async logout(refreshToken: string): Promise<void> {
    await request<void>('/manager/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    })
  },
}
