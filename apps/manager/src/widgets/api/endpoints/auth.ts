/**
 * @name auth.ts
 * @description 管理端认证接口。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { LoginResponse, MeResponse } from '@widget/api/interface/auth'
import { request } from '@widget/api/lib/http'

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
