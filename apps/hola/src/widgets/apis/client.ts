import { platform } from '../../platform'
import { AUTH_COOKIE_MAX_AGE_SECONDS, SESSION_KEY } from '../constants/session'

const COOKIE_NAME = 'colax.auth.v1'

export interface AuthState {
  readonly email: string
  readonly userId: string
  readonly accessToken: string
  readonly refreshToken: string
}

interface AuthTokens {
  readonly accessToken: string
  readonly refreshToken: string
  readonly tokenType: string
  readonly expiresIn: number
}

interface AuthResponse {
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

export interface SessionItem {
  readonly id: string
  readonly title: string
  readonly status: 'active' | 'archived'
  readonly providerKind: string | null
  readonly model: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

export interface SessionEvent {
  readonly id: number
  readonly sessionId: string
  readonly seq: number
  readonly type: string
  readonly payload: Record<string, unknown>
  readonly createdAt: string
}

export interface SessionDraft {
  readonly title: string
  readonly providerKind?: 'openai' | 'anthropic' | 'deepseek' | 'custom'
  readonly model?: string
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
  readonly error?: { readonly code?: string; readonly message?: string }
}

function decode(value: string | undefined): AuthState | undefined {
  if (value === undefined || value === '') return undefined
  try {
    const parsed = JSON.parse(decodeURIComponent(value)) as Partial<AuthState>
    if (
      typeof parsed.email === 'string' &&
      typeof parsed.userId === 'string' &&
      typeof parsed.accessToken === 'string' &&
      typeof parsed.refreshToken === 'string'
    ) {
      return parsed as AuthState
    }
  } catch {
    // A malformed cookie is treated as signed out.
  }
  return undefined
}

function cookieValue(): string | undefined {
  const prefix = `${COOKIE_NAME}=`
  for (const part of document.cookie.split(';')) {
    const entry = part.trim()
    if (entry.startsWith(prefix)) return entry.slice(prefix.length)
  }
  return undefined
}

/** The cookie is canonical because nginx routes by it; localStorage is a mirror. */
export function readAuth(): AuthState | undefined {
  const fromCookie = decode(cookieValue())
  if (fromCookie !== undefined) return fromCookie
  try {
    return decode(localStorage.getItem(SESSION_KEY) ?? undefined)
  } catch {
    return undefined
  }
}

export function writeAuth(next: AuthState): void {
  const domain = platform.authCookieDomain()
  const suffix = domain === undefined ? '' : `; Domain=${domain}`
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(JSON.stringify(next))}; Path=/; SameSite=Lax; Max-Age=${AUTH_COOKIE_MAX_AGE_SECONDS}${suffix}`
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(next))
  } catch {
    // Storage can be unavailable in hardened browsers.
  }
}

export function clearAuth(): void {
  document.cookie = `${COOKIE_NAME}=; Path=/; SameSite=Lax; Max-Age=0`
  const domain = platform.authCookieDomain()
  if (domain !== undefined) {
    document.cookie = `${COOKIE_NAME}=; Path=/; Domain=${domain}; SameSite=Lax; Max-Age=0`
  }
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // Ignore storage errors.
  }
}

async function raw<T>(path: string, init: RequestInit, token?: string): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('accept', 'application/json')
  if (init.body !== undefined) headers.set('content-type', 'application/json')
  if (token !== undefined) headers.set('authorization', `Bearer ${token}`)

  let response: Response
  try {
    response = await fetch(`${platform.apiBase}${path}`, { ...init, headers })
  } catch {
    throw new ApiError('NETWORK_ERROR', '无法连接 Server，请确认它已在运行', 0)
  }
  if (response.status === 204) return undefined as T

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

let refreshing: Promise<AuthState | undefined> | undefined

async function refresh(current: AuthState): Promise<AuthState | undefined> {
  if (refreshing !== undefined) return refreshing
  refreshing = (async () => {
    try {
      const body = await raw<{ tokens: AuthTokens }>('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      })
      const next: AuthState = {
        ...current,
        accessToken: body.tokens.accessToken,
        refreshToken: body.tokens.refreshToken,
      }
      writeAuth(next)
      return next
    } catch {
      return undefined
    } finally {
      refreshing = undefined
    }
  })()
  return refreshing
}

async function request<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const auth = readAuth()
  try {
    return await raw<T>(path, init, auth?.accessToken)
  } catch (error) {
    if (!retried && error instanceof ApiError && error.status === 401 && auth !== undefined) {
      const next = await refresh(auth)
      if (next !== undefined) return request<T>(path, init, true)
    }
    throw error
  }
}

export const api = {
  async login(email: string, password: string): Promise<AuthState> {
    const body = await raw<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    const next: AuthState = {
      email: body.user.email,
      userId: body.user.id,
      accessToken: body.tokens.accessToken,
      refreshToken: body.tokens.refreshToken,
    }
    writeAuth(next)
    return next
  },

  async register(email: string, password: string, displayName?: string): Promise<AuthState> {
    const body = await raw<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        ...(displayName === undefined || displayName === '' ? {} : { displayName }),
      }),
    })
    const next: AuthState = {
      email: body.user.email,
      userId: body.user.id,
      accessToken: body.tokens.accessToken,
      refreshToken: body.tokens.refreshToken,
    }
    writeAuth(next)
    return next
  },

  async logout(): Promise<void> {
    const auth = readAuth()
    if (auth !== undefined) {
      try {
        await raw<void>('/auth/logout', {
          method: 'POST',
          body: JSON.stringify({ refreshToken: auth.refreshToken }),
        })
      } catch {
        // Remote revocation failure must not block the local sign-out.
      }
    }
    clearAuth()
  },

  me(): Promise<MeResponse> {
    return request<MeResponse>('/me')
  },

  listSessions(status?: 'active' | 'archived'): Promise<{ sessions: SessionItem[] }> {
    const query = status === undefined ? '' : `?status=${status}`
    return request<{ sessions: SessionItem[] }>(`/sessions${query}`, { method: 'GET' })
  },

  createSession(draft: SessionDraft): Promise<{ session: SessionItem }> {
    return request<{ session: SessionItem }>('/sessions', {
      method: 'POST',
      body: JSON.stringify(draft),
    })
  },

  updateSession(
    id: string,
    patch: { title?: string; status?: 'active' | 'archived' },
  ): Promise<{ session: SessionItem }> {
    return request<{ session: SessionItem }>(`/sessions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteSession(id: string): Promise<void> {
    return request<void>(`/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  listEvents(id: string): Promise<{ events: SessionEvent[] }> {
    return request<{ events: SessionEvent[] }>(`/sessions/${encodeURIComponent(id)}/events`, {
      method: 'GET',
    })
  },

  ensureHost(): Promise<{ host: { url: string } }> {
    return request<{ host: { url: string } }>('/hosts/ensure', { method: 'POST' })
  },
}
