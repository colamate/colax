/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { platform } from '../platform'
import { AUTH_COOKIE_MAX_AGE_SECONDS, SESSION_KEY } from '../../common/config/session'

const COOKIE_NAME = 'colax.auth.v1'
/** 外壳监听该事件，把界面切回登录页并保留返回目标。 */
export const AUTH_EXPIRED_EVENT = 'colax:auth-expired'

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
  readonly projectId: string | null
  readonly workspaceDir: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

export interface SessionAttachment {
  readonly id: string
  readonly name: string
  readonly path: string
  readonly kind: 'file' | 'image' | 'link'
  readonly size: number | null
}

export interface SessionDetail extends SessionItem {
  readonly agentIds: string[]
  readonly attachments: SessionAttachment[]
}

export interface ChatTool {
  readonly callId: string
  readonly name: string
  readonly arguments: string
  readonly output?: string
  readonly isError?: boolean
  readonly status: 'running' | 'done' | 'error'
}

export interface ChatMessage {
  readonly id: number
  readonly role: 'user' | 'assistant' | 'reasoning' | 'tool' | 'stopped'
  readonly text: string
  readonly createdAt: string
  readonly tool?: ChatTool
}

export type ChatFrame =
  | { type: 'status'; status: 'starting' | 'running' | 'idle' }
  | { type: 'assistant'; text: string }
  | { type: 'reasoning'; text: string }
  | { type: 'tool-call'; callId: string; name: string; arguments: string }
  | { type: 'tool-result'; callId: string; output: string; isError: boolean }
  | { type: 'error'; message: string }
  | { type: 'stopped' }
  | { type: 'done' }

export interface ProjectItem {
  readonly id: string
  readonly name: string
  readonly path: string
  readonly description: string | null
  readonly status: 'active' | 'archived'
  readonly createdAt: string
  readonly updatedAt: string
}

/** 模型供应商的安全投影，密钥只以 `hasApiKey` 表示。 */
export interface ProviderItem {
  readonly id: string
  readonly kind: 'openai' | 'anthropic' | 'deepseek' | 'custom'
  readonly label: string
  readonly baseUrl: string | null
  readonly model: string | null
  readonly contextWindow: number | null
  readonly maxOutput: number | null
  readonly reasoning: boolean
  readonly priority: number
  readonly isDefault: boolean
  readonly enabled: boolean
  /** 接口只告知是否已保存密钥，永远不会返回密钥本身。 */
  readonly hasApiKey: boolean
  readonly createdAt: string
  readonly updatedAt: string
}

/** 新建/更新供应商的请求体；`apiKey` 只写，留空表示保持原值。 */
export interface ProviderDraft {
  readonly kind: ProviderItem['kind']
  readonly label: string
  readonly baseUrl?: string | null
  readonly apiKey?: string | null
  readonly model?: string | null
  readonly contextWindow?: number | null
  readonly maxOutput?: number | null
  readonly reasoning?: boolean
  readonly priority?: number
  readonly isDefault?: boolean
  readonly enabled?: boolean
}

export interface SkillItem {
  readonly id: string
  readonly name: string
  readonly source: 'builtin' | 'local' | 'registry'
  readonly config: Record<string, unknown> | null
  readonly enabled: boolean
  readonly updatedAt: string
}

export interface McpServerItem {
  readonly id: string
  readonly name: string
  readonly transport: 'stdio' | 'http' | 'sse'
  readonly config: Record<string, unknown> | null
  readonly enabled: boolean
  readonly updatedAt: string
}

export interface AgentItem {
  readonly id: string
  readonly name: string
  readonly description: string | null
  readonly config: Record<string, unknown> | null
  readonly enabled: boolean
  readonly updatedAt: string
}

export interface TaskItem {
  readonly id: string
  readonly title: string
  readonly description: string | null
  readonly projectId: string | null
  readonly assigneeAgentId: string | null
  readonly status: 'todo' | 'doing' | 'done' | 'blocked'
  readonly priority: 'low' | 'medium' | 'high'
  readonly dueAt: string | null
  readonly updatedAt: string
}

export interface ResourceItem {
  readonly id: string
  readonly name: string
  readonly kind: 'file' | 'link' | 'note'
  readonly location: string
  readonly description: string | null
  readonly projectId: string | null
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
  readonly providerKind?: 'openai' | 'anthropic' | 'deepseek' | 'custom' | null
  readonly model?: string | null
  readonly projectId?: string | null
  readonly workspaceDir?: string | null
  readonly agentIds?: string[]
  readonly attachments?: Array<{
    readonly name: string
    readonly path: string
    readonly kind?: 'file' | 'image' | 'link'
    readonly size?: number
  }>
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
    // Cookie 内容损坏时按未登录处理。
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

/** Cookie 是事实源（nginx 依赖它路由），localStorage 只是镜像。 */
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
    // 加固浏览器可能禁用 localStorage。
  }
}

function notifyAuthExpired(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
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
    // 清除失败不阻断退出流程。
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
    if (!retried && error instanceof ApiError && error.status === 401) {
      if (auth !== undefined) {
        const next = await refresh(auth)
        if (next !== undefined) return request<T>(path, init, true)
      }
      // Both tokens are dead (or there was no session): clear local state so the
      // shell can return to the login page instead of staying in a broken shell.
      clearAuth()
      notifyAuthExpired()
      throw new ApiError('AUTH_EXPIRED', '登录已过期，请重新登录', 401)
    }
    throw error
  }
}

async function postChatStream(
  path: string,
  body: string | undefined,
  onFrame: (frame: ChatFrame) => void,
): Promise<void> {
  const auth = readAuth()
  let response: Response
  try {
    response = await fetch(`${platform.apiBase}${path}`, {
      method: 'POST',
      headers: {
        accept: 'text/event-stream',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(auth === undefined ? {} : { authorization: `Bearer ${auth.accessToken}` }),
      },
      ...(body === undefined ? {} : { body }),
    })
  } catch {
    throw new ApiError('NETWORK_ERROR', '无法连接 Server，请确认它已在运行', 0)
  }
  if (response.status === 401) {
    clearAuth()
    notifyAuthExpired()
    throw new ApiError('AUTH_EXPIRED', '登录已过期，请重新登录', 401)
  }
  if (!response.ok || response.body === null) {
    throw new ApiError(
      'CHAT_STREAM_FAILED',
      `会话请求失败（HTTP ${response.status}）`,
      response.status,
    )
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let boundary = buffer.indexOf('\n\n')
    while (boundary >= 0) {
      const chunk = buffer.slice(0, boundary)
      buffer = buffer.slice(boundary + 2)
      for (const line of chunk.split('\n')) {
        if (!line.startsWith('data:')) continue
        try {
          onFrame(JSON.parse(line.slice(5).trim()) as ChatFrame)
        } catch {
          // 单帧解析失败只跳过该帧，避免整轮对话中断。
        }
      }
      boundary = buffer.indexOf('\n\n')
    }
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
        // 服务端撤销失败不能阻断本地退出。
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

  getSession(id: string): Promise<{ session: SessionDetail }> {
    return request<{ session: SessionDetail }>(`/sessions/${encodeURIComponent(id)}`, {
      method: 'GET',
    })
  },

  createSession(draft: SessionDraft): Promise<{ session: SessionDetail }> {
    return request<{ session: SessionDetail }>('/sessions', {
      method: 'POST',
      body: JSON.stringify(draft),
    })
  },

  updateSession(
    id: string,
    patch: Partial<SessionDraft> & { status?: 'active' | 'archived' },
  ): Promise<{ session: SessionDetail }> {
    return request<{ session: SessionDetail }>(`/sessions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteSession(id: string): Promise<void> {
    return request<void>(`/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  /** 批量软删除会话；不属于当前用户的 id 会被服务端静默忽略。 */
  deleteSessions(ids: readonly string[]): Promise<{ deleted: number; ids: string[] }> {
    return request<{ deleted: number; ids: string[] }>('/sessions/batch-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    })
  },

  listEvents(id: string): Promise<{ events: SessionEvent[] }> {
    return request<{ events: SessionEvent[] }>(`/sessions/${encodeURIComponent(id)}/events`, {
      method: 'GET',
    })
  },

  ensureHost(workspaceDir?: string | null): Promise<{ host: { url: string } }> {
    return request<{ host: { url: string } }>('/hosts/ensure', {
      method: 'POST',
      body: JSON.stringify({ workspaceDir: workspaceDir ?? undefined }),
    })
  },

  listChatMessages(id: string): Promise<{ messages: ChatMessage[] }> {
    return request<{ messages: ChatMessage[] }>(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/messages`,
      { method: 'GET' },
    )
  },

  /**
   * POST the turn and consume the SSE response. EventSource cannot carry the
   * bearer token, so the stream is read from a regular authenticated fetch.
   */
  async streamChatMessage(
    id: string,
    text: string,
    onFrame: (frame: ChatFrame) => void,
  ): Promise<void> {
    return postChatStream(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/messages`,
      JSON.stringify({ text }),
      onFrame,
    )
  },

  async regenerateChatMessage(id: string, onFrame: (frame: ChatFrame) => void): Promise<void> {
    return postChatStream(
      `/openbot/chat/sessions/${encodeURIComponent(id)}/regenerate`,
      undefined,
      onFrame,
    )
  },

  stopChat(id: string): Promise<{ stopped: boolean }> {
    return request<{ stopped: boolean }>(`/openbot/chat/sessions/${encodeURIComponent(id)}/stop`, {
      method: 'POST',
    })
  },

  listProjects(): Promise<{ projects: ProjectItem[] }> {
    return request<{ projects: ProjectItem[] }>('/openbot/projects', { method: 'GET' })
  },

  createProject(input: {
    name: string
    path: string
    description?: string
    status?: 'active' | 'archived'
  }): Promise<{ project: ProjectItem }> {
    return request<{ project: ProjectItem }>('/openbot/projects', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  updateProject(
    id: string,
    patch: Partial<{
      name: string
      path: string
      description: string | null
      status: 'active' | 'archived'
    }>,
  ): Promise<{ project: ProjectItem }> {
    return request<{ project: ProjectItem }>(`/openbot/projects/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteProject(id: string): Promise<void> {
    return request<void>(`/openbot/projects/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  /** 列出当前用户的供应商，默认项与优先级由服务端排序。 */
  listProviders(): Promise<{ providers: ProviderItem[] }> {
    return request<{ providers: ProviderItem[] }>('/openbot/providers', { method: 'GET' })
  },

  createProvider(draft: ProviderDraft): Promise<{ provider: ProviderItem }> {
    return request<{ provider: ProviderItem }>('/openbot/providers', {
      method: 'POST',
      body: JSON.stringify(draft),
    })
  },

  updateProvider(id: string, patch: Partial<ProviderDraft>): Promise<{ provider: ProviderItem }> {
    return request<{ provider: ProviderItem }>(`/openbot/providers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteProvider(id: string): Promise<void> {
    return request<void>(`/openbot/providers/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  listSkills(): Promise<{ skills: SkillItem[] }> {
    return request<{ skills: SkillItem[] }>('/openbot/assets/skills', { method: 'GET' })
  },

  createSkill(input: {
    name: string
    source?: 'builtin' | 'local' | 'registry'
    config?: Record<string, unknown>
    enabled?: boolean
  }): Promise<{ skill: SkillItem }> {
    return request<{ skill: SkillItem }>('/openbot/assets/skills', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  updateSkill(
    id: string,
    patch: Partial<{
      name: string
      source: 'builtin' | 'local' | 'registry'
      config: Record<string, unknown> | null
      enabled: boolean
    }>,
  ): Promise<{ skill: SkillItem }> {
    return request<{ skill: SkillItem }>(`/openbot/assets/skills/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteSkill(id: string): Promise<void> {
    return request<void>(`/openbot/assets/skills/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },

  listMcpServers(): Promise<{ mcpServers: McpServerItem[] }> {
    return request<{ mcpServers: McpServerItem[] }>('/openbot/assets/mcp-servers', {
      method: 'GET',
    })
  },

  createMcpServer(input: {
    name: string
    transport: 'stdio' | 'http' | 'sse'
    config?: Record<string, unknown>
    enabled?: boolean
  }): Promise<{ mcpServer: McpServerItem }> {
    return request<{ mcpServer: McpServerItem }>('/openbot/assets/mcp-servers', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  updateMcpServer(
    id: string,
    patch: Partial<{
      name: string
      transport: 'stdio' | 'http' | 'sse'
      config: Record<string, unknown> | null
      enabled: boolean
    }>,
  ): Promise<{ mcpServer: McpServerItem }> {
    return request<{ mcpServer: McpServerItem }>(
      `/openbot/assets/mcp-servers/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
    )
  },

  deleteMcpServer(id: string): Promise<void> {
    return request<void>(`/openbot/assets/mcp-servers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },

  listAgents(): Promise<{ agents: AgentItem[] }> {
    return request<{ agents: AgentItem[] }>('/openbot/assets/agents', { method: 'GET' })
  },

  createAgent(input: {
    name: string
    description?: string
    config?: Record<string, unknown>
    enabled?: boolean
  }): Promise<{ agent: AgentItem }> {
    return request<{ agent: AgentItem }>('/openbot/assets/agents', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  updateAgent(
    id: string,
    patch: Partial<{
      name: string
      description: string | null
      config: Record<string, unknown> | null
      enabled: boolean
    }>,
  ): Promise<{ agent: AgentItem }> {
    return request<{ agent: AgentItem }>(`/openbot/assets/agents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteAgent(id: string): Promise<void> {
    return request<void>(`/openbot/assets/agents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },

  listTasks(query: { status?: TaskItem['status']; projectId?: string } = {}): Promise<{
    tasks: TaskItem[]
  }> {
    const params = new URLSearchParams()
    if (query.status !== undefined) params.set('status', query.status)
    if (query.projectId !== undefined) params.set('projectId', query.projectId)
    const suffix = params.size === 0 ? '' : `?${params.toString()}`
    return request<{ tasks: TaskItem[] }>(`/openbot/tasks${suffix}`, { method: 'GET' })
  },

  createTask(input: {
    title: string
    description?: string
    projectId?: string | null
    assigneeAgentId?: string | null
    status?: TaskItem['status']
    priority?: TaskItem['priority']
    dueAt?: string | null
  }): Promise<{ task: TaskItem }> {
    return request<{ task: TaskItem }>('/openbot/tasks', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  updateTask(
    id: string,
    patch: Partial<{
      title: string
      description: string | null
      projectId: string | null
      assigneeAgentId: string | null
      status: TaskItem['status']
      priority: TaskItem['priority']
      dueAt: string | null
    }>,
  ): Promise<{ task: TaskItem }> {
    return request<{ task: TaskItem }>(`/openbot/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteTask(id: string): Promise<void> {
    return request<void>(`/openbot/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  listResources(query: { kind?: ResourceItem['kind']; projectId?: string } = {}): Promise<{
    resources: ResourceItem[]
  }> {
    const params = new URLSearchParams()
    if (query.kind !== undefined) params.set('kind', query.kind)
    if (query.projectId !== undefined) params.set('projectId', query.projectId)
    const suffix = params.size === 0 ? '' : `?${params.toString()}`
    return request<{ resources: ResourceItem[] }>(`/openbot/resources${suffix}`, { method: 'GET' })
  },

  createResource(input: {
    name: string
    kind?: ResourceItem['kind']
    location: string
    description?: string
    projectId?: string | null
  }): Promise<{ resource: ResourceItem }> {
    return request<{ resource: ResourceItem }>('/openbot/resources', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  updateResource(
    id: string,
    patch: Partial<{
      name: string
      kind: ResourceItem['kind']
      location: string
      description: string | null
      projectId: string | null
    }>,
  ): Promise<{ resource: ResourceItem }> {
    return request<{ resource: ResourceItem }>(`/openbot/resources/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  deleteResource(id: string): Promise<void> {
    return request<void>(`/openbot/resources/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },
}
