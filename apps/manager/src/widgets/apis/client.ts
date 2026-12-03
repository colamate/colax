/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

const API_BASE = (import.meta.env.VITE_API_BASE ?? 'http://127.0.0.1:3000').replace(/\/$/, '')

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

export interface UserItem {
  id: string
  email: string
  displayName: string
  status: 'active' | 'disabled'
  avatarUrl: string | null
  lastLoginAt: string | null
  createdAt: string
  roles: string[]
}

export interface ManagerItem {
  id: string
  email: string
  displayName: string
  status: 'active' | 'disabled'
  lastLoginAt: string | null
  createdAt: string
  roles: string[]
}

export interface RoleItem {
  code: string
  name: string
  description: string | null
  scope: 'user' | 'manager' | 'both'
  permissions: string[]
  userCount: number
  managerCount: number
  builtIn: boolean
}

export interface PermissionItem {
  code: string
  name: string
  description: string | null
}

export interface AuditItem {
  id: string
  actorKind: string
  actorId: string | null
  action: string
  targetKind: string | null
  targetId: string | null
  metadata: Record<string, unknown> | null
  ip: string | null
  createdAt: string
}

export interface Page<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface ListParams {
  query?: string
  status?: 'active' | 'disabled'
  page?: number
  pageSize?: number
}

export interface RoleDraft {
  code: string
  name: string
  description?: string
  scope: RoleItem['scope']
  permissionCodes: string[]
}

export interface ManagerDraft {
  email: string
  password: string
  displayName: string
  roleCodes: string[]
}

export class ApiError extends Error {
  readonly code: string
  readonly status: number

  constructor(code: string, message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

interface ErrorBody {
  error?: { code?: string; message?: string }
}

async function request<T>(path: string, init: RequestInit, token?: string): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('content-type', 'application/json')
  headers.set('accept', 'application/json')
  if (token !== undefined) {
    headers.set('authorization', `Bearer ${token}`)
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers })
  } catch {
    throw new ApiError('NETWORK_ERROR', '无法连接 Server，请确认它已在运行', 0)
  }

  if (response.status === 204) {
    return undefined as unknown as T
  }

  const text = await response.text()
  let body: unknown = null
  if (text.length > 0) {
    try {
      body = JSON.parse(text)
    } catch {
      body = null
    }
  }

  if (!response.ok) {
    const error = (body as ErrorBody | null)?.error
    throw new ApiError(
      error?.code ?? 'HTTP_ERROR',
      error?.message ?? `请求失败（HTTP ${response.status}）`,
      response.status,
    )
  }

  return body as T
}

function queryString(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value))
    }
  }
  const result = search.toString()
  return result.length === 0 ? '' : `?${result}`
}

interface UserPageResponse {
  users: UserItem[]
  total: number
  page: number
  pageSize: number
}

interface ManagerPageResponse {
  managers: ManagerItem[]
  total: number
  page: number
  pageSize: number
}

interface AuditPageResponse {
  logs: AuditItem[]
  total: number
  page: number
  pageSize: number
}

export const api = {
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

  async listUsers(token: string, params: ListParams = {}): Promise<Page<UserItem>> {
    const body = await request<UserPageResponse>(
      `/manager/users${queryString({ ...params })}`,
      { method: 'GET' },
      token,
    )
    return { items: body.users, total: body.total, page: body.page, pageSize: body.pageSize }
  },

  async updateUserStatus(token: string, id: string, status: UserItem['status']): Promise<UserItem> {
    const body = await request<{ user: UserItem }>(
      `/manager/users/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      token,
    )
    return body.user
  },

  async setUserRoles(token: string, id: string, roleCodes: string[]): Promise<string[]> {
    const body = await request<{ roles: string[] }>(
      `/manager/users/${encodeURIComponent(id)}/roles`,
      { method: 'PUT', body: JSON.stringify({ roleCodes }) },
      token,
    )
    return body.roles
  },

  async listRoles(token: string, scope?: RoleItem['scope']): Promise<RoleItem[]> {
    const body = await request<{ roles: RoleItem[] }>(
      `/manager/roles${queryString({ scope })}`,
      { method: 'GET' },
      token,
    )
    return body.roles
  },

  async createRole(token: string, draft: RoleDraft): Promise<RoleItem> {
    const body = await request<{ role: RoleItem }>(
      '/manager/roles',
      {
        method: 'POST',
        body: JSON.stringify(draft),
      },
      token,
    )
    return body.role
  },

  async updateRole(token: string, code: string, draft: Partial<RoleDraft>): Promise<RoleItem> {
    const body = await request<{ role: RoleItem }>(
      `/manager/roles/${encodeURIComponent(code)}`,
      { method: 'PATCH', body: JSON.stringify(draft) },
      token,
    )
    return body.role
  },

  async deleteRole(token: string, code: string): Promise<void> {
    await request<void>(`/manager/roles/${encodeURIComponent(code)}`, { method: 'DELETE' }, token)
  },

  async listPermissions(token: string): Promise<PermissionItem[]> {
    const body = await request<{ permissions: PermissionItem[] }>(
      '/manager/permissions',
      { method: 'GET' },
      token,
    )
    return body.permissions
  },

  async listManagers(token: string, params: ListParams = {}): Promise<Page<ManagerItem>> {
    const body = await request<ManagerPageResponse>(
      `/manager/managers${queryString({ ...params })}`,
      { method: 'GET' },
      token,
    )
    return { items: body.managers, total: body.total, page: body.page, pageSize: body.pageSize }
  },

  async createManager(token: string, draft: ManagerDraft): Promise<ManagerItem> {
    const body = await request<{ manager: ManagerItem }>(
      '/manager/managers',
      { method: 'POST', body: JSON.stringify(draft) },
      token,
    )
    return body.manager
  },

  async updateManagerStatus(
    token: string,
    id: string,
    status: ManagerItem['status'],
  ): Promise<ManagerItem> {
    const body = await request<{ manager: ManagerItem }>(
      `/manager/managers/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      token,
    )
    return body.manager
  },

  async setManagerRoles(token: string, id: string, roleCodes: string[]): Promise<string[]> {
    const body = await request<{ roles: string[] }>(
      `/manager/managers/${encodeURIComponent(id)}/roles`,
      { method: 'PUT', body: JSON.stringify({ roleCodes }) },
      token,
    )
    return body.roles
  },

  async listAuditLogs(
    token: string,
    params: ListParams & { action?: string } = {},
  ): Promise<Page<AuditItem>> {
    const body = await request<AuditPageResponse>(
      `/manager/audit-logs${queryString({ ...params })}`,
      { method: 'GET' },
      token,
    )
    return { items: body.logs, total: body.total, page: body.page, pageSize: body.pageSize }
  },
}

export const apiBase = API_BASE
