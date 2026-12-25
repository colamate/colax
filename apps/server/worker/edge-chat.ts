/**
 * @name edge-chat.ts
 * @description Cloudflare Workers 的原生 AI 对话运行时：直连模型 API 并流式落库事件。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { and, eq } from 'drizzle-orm'

import { db } from '@common/database/client.js'
import { holaSessions } from '@common/database/schema.js'
import { env } from '@common/libs/env.js'
import { badRequest, notFound } from '@common/libs/app-error.js'
import { parseInput } from '@common/libs/validation.js'
import { API_ROUTES } from '@biz/router.js'
import { FeedbackSchema, SendChatMessageSchema } from '@biz/hola/chat/chat.schemas.js'
import { friendlyChatError } from '@widget/chat/chat-errors.js'
import { clearLiveActivity, liveActivity, recordLiveFrame } from '@widget/chat/chat-live.js'
import {
  clearSessionError,
  isSessionRunning,
  markSessionError,
  markSessionRunning,
} from '@widget/chat/chat-status.js'
import { CHAT_COMMANDS, parseSlashCommand } from '@widget/chat/chat.commands.js'
import { isPermissionPresetId } from '@widget/chat/chat.permissions.js'
import { parseGoalCommand } from '@widget/chat/chat.goal.js'
import { createFeedback, listFeedback } from '@widget/chat/chat.feedback.js'
import { listSessionJobs } from '@widget/chat/chat.jobs.js'
import { listSessionSubagents } from '@widget/chat/chat.subagents.js'
import { listPendingApprovals, resolveApproval } from '@widget/chat/chat.approvals.js'
import { answerQuestion, holdQuestion, listPendingQuestions } from '@widget/chat/chat.questions.js'
import { lastUserText, listChatMessages } from '@widget/chat/chat.history.js'
import { resolveChatProvider } from '@widget/openbot/providers/providers.service.js'
import {
  getSessionPlanMode,
  saveSessionPlan,
  setSessionPermissionPreset,
  toggleSessionPlanMode,
} from '@widget/session/session.service.js'
import {
  clearSessionGoal,
  readSessionGoal,
  setSessionGoal,
  setSessionGoalStatus,
} from '@widget/session/session.goal.js'
import {
  appendEvent,
  DEFAULT_SESSION_TITLE,
  deriveSessionTitle,
  getSession,
} from '@widget/session/session.service.js'
import type { ChatFrame, ChatNotice, ChatUsage, SessionLike } from '@widget/chat/chat.types.js'
import type { EdgeApp, EdgeReply, EdgeRequest } from '@worker/fastify-lite.js'

interface ResolvedEdgeRoute {
  kind: 'openai' | 'anthropic' | 'deepseek' | 'custom'
  label: string
  baseUrl: string
  model: string
  apiKey: string
  contextWindow: number | null
  maxOutput: number | null
}

interface ActiveTurn {
  controller: AbortController
  stopped: boolean
}

const activeTurns = new Map<string, ActiveTurn>()

function ownerIdOf(request: EdgeRequest): string {
  const ownerId = request.auth?.sub
  if (ownerId === undefined) {
    throw new Error('authenticateUser must populate request.auth')
  }
  return ownerId
}

function resolveEdgeProvider(
  resolved: Awaited<ReturnType<typeof resolveChatProvider>>,
  session: SessionLike,
): ResolvedEdgeRoute | undefined {
  if (resolved !== undefined) {
    const provider = resolved.provider
    const baseUrl = provider.baseUrl?.trim() ?? ''
    const model = session.model ?? provider.model ?? ''
    const apiKey =
      (resolved.apiKey ?? '') !== ''
        ? (resolved.apiKey ?? '')
        : provider.apiKeyEnv === null || provider.apiKeyEnv === ''
          ? ''
          : (process.env[provider.apiKeyEnv] ?? '')
    if (baseUrl === '' || model === '' || apiKey === '') return undefined
    return {
      kind: provider.kind,
      label: provider.label,
      baseUrl,
      model,
      apiKey,
      contextWindow: session.contextWindow ?? provider.contextWindow,
      maxOutput: session.maxOutput ?? provider.maxOutput,
    }
  }
  // 用户在设置里未配置供应商时回退到部署级 OPENBOT_CHAT_*。
  if (env.OPENBOT_CHAT_BASE_URL === '') return undefined
  const apiKey = process.env[env.OPENBOT_CHAT_API_KEY_ENV] ?? ''
  const model = session.model ?? env.OPENBOT_CHAT_MODEL
  if (apiKey === '' || model === '') return undefined
  return {
    kind: env.OPENBOT_CHAT_PROVIDER.includes('anthropic')
      ? 'anthropic'
      : env.OPENBOT_CHAT_PROVIDER.includes('openai')
        ? 'openai'
        : env.OPENBOT_CHAT_PROVIDER.includes('deepseek')
          ? 'deepseek'
          : 'custom',
    label: env.OPENBOT_CHAT_PROVIDER,
    baseUrl: env.OPENBOT_CHAT_BASE_URL,
    model,
    apiKey,
    contextWindow: session.contextWindow,
    maxOutput: session.maxOutput,
  }
}

async function resolveForSession(
  ownerId: string,
  session: SessionLike & { providerKind?: string | null },
): Promise<ResolvedEdgeRoute | undefined> {
  const kind =
    session.providerKind === null || session.providerKind === undefined
      ? undefined
      : (session.providerKind as 'openai' | 'anthropic' | 'deepseek' | 'custom')
  const resolved = await resolveChatProvider(ownerId, kind).catch(() => undefined)
  return resolveEdgeProvider(resolved, session)
}

function mapUsage(raw: Record<string, unknown> | undefined): ChatUsage | undefined {
  if (raw === undefined) return undefined
  const input = Number(raw.prompt_tokens ?? raw.input_tokens ?? Number.NaN)
  const output = Number(raw.completion_tokens ?? raw.output_tokens ?? Number.NaN)
  if (!Number.isFinite(input) || !Number.isFinite(output)) return undefined
  const totalRaw = Number(raw.total_tokens ?? input + output)
  const total = Number.isFinite(totalRaw) ? totalRaw : input + output
  const details = raw.prompt_tokens_details as { cached_tokens?: unknown } | undefined
  const cacheRead = Number(details?.cached_tokens ?? raw.cache_read_input_tokens ?? Number.NaN)
  const cacheWrite = Number(raw.cache_creation_input_tokens ?? Number.NaN)
  return {
    inputTokens: input,
    outputTokens: output,
    totalTokens: total,
    ...(Number.isFinite(cacheRead) ? { cacheReadTokens: cacheRead } : {}),
    ...(Number.isFinite(cacheWrite) ? { cacheWriteTokens: cacheWrite } : {}),
  }
}

function textOfContent(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === 'string') return item
        if (typeof item === 'object' && item !== null) {
          const text = (item as { text?: unknown }).text
          if (typeof text === 'string') return text
          if (typeof text === 'object' && text !== null) {
            const nested = (text as { value?: unknown }).value
            if (typeof nested === 'string') return nested
          }
        }
        return ''
      })
      .join('')
  }
  return ''
}

function completionsUrl(baseUrl: string, kind: ResolvedEdgeRoute['kind']): string {
  const base = baseUrl.trim().replace(/\/+$/, '')
  if (kind === 'anthropic') {
    const root = base.endsWith('/v1') ? base.slice(0, -3) : base
    return `${root}/v1/messages`
  }
  if (base.endsWith('/chat/completions')) return base
  return `${base}/chat/completions`
}

async function consumeSse(response: Response, onData: (data: string) => void): Promise<void> {
  const body = response.body
  if (body === null) return
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let boundary = buffer.indexOf('\n\n')
      while (boundary >= 0) {
        const block = buffer.slice(0, boundary)
        buffer = buffer.slice(boundary + 2)
        for (const rawLine of block.split('\n')) {
          const line = rawLine.replace(/\r$/, '')
          if (line.startsWith('data:')) {
            const data = line.slice(5).trim()
            if (data !== '') onData(data)
          }
        }
        boundary = buffer.indexOf('\n\n')
      }
    }
    for (const rawLine of buffer.split('\n')) {
      const line = rawLine.replace(/\r$/, '')
      if (line.startsWith('data:')) {
        const data = line.slice(5).trim()
        if (data !== '') onData(data)
      }
    }
  } finally {
    reader.releaseLock()
  }
}

interface StreamState {
  text: string
  reasoning: string
  model: string
  usage: ChatUsage | undefined
  onDelta: (kind: 'text' | 'reasoning', chunk: string) => void
}

async function requestOpenAiCompatible(
  route: ResolvedEdgeRoute,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  systemPrompt: string,
  signal: AbortSignal,
  state: StreamState,
): Promise<void> {
  const response = await fetch(completionsUrl(route.baseUrl, route.kind), {
    method: 'POST',
    headers: {
      authorization: `Bearer ${route.apiKey}`,
      'content-type': 'application/json',
      accept: 'text/event-stream',
    },
    body: JSON.stringify({
      model: route.model,
      stream: true,
      messages: [
        { role: 'system', content: systemPrompt },
        ...history.map((item) => ({ role: item.role, content: item.content })),
      ],
      ...(route.maxOutput !== null ? { max_tokens: route.maxOutput } : {}),
    }),
    signal,
  })
  if (!response.ok) {
    const raw = await response.text().catch(() => '')
    const detail = raw.slice(0, 400).replace(/\s+/g, ' ').trim()
    throw new Error(`HTTP ${response.status} ${detail}`)
  }
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('text/event-stream')) {
    const payload = (await response.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: unknown; reasoning_content?: unknown } }>
      usage?: Record<string, unknown>
      error?: { message?: string }
    } | null
    if (payload?.error?.message !== undefined) throw new Error(payload.error.message)
    const message = payload?.choices?.[0]?.message
    const reasoning = textOfContent(message?.reasoning_content)
    if (reasoning !== '') {
      state.reasoning += reasoning
      state.onDelta('reasoning', reasoning)
    }
    const text = textOfContent(message?.content)
    if (text !== '') {
      state.text += text
      state.onDelta('text', text)
    }
    state.usage = mapUsage(payload?.usage)
    return
  }
  await consumeSse(response, (data) => {
    if (data === '[DONE]') return
    let parsed: {
      choices?: Array<{
        delta?: { content?: unknown; reasoning_content?: unknown; reasoning?: unknown }
      }>
      usage?: Record<string, unknown>
      error?: { message?: string }
    }
    try {
      parsed = JSON.parse(data) as typeof parsed
    } catch {
      return
    }
    if (parsed.error?.message !== undefined) throw new Error(parsed.error.message)
    if (parsed.usage !== undefined) state.usage = mapUsage(parsed.usage) ?? state.usage
    const delta = parsed.choices?.[0]?.delta
    if (delta === undefined) return
    const reasoning = textOfContent(delta.reasoning_content ?? delta.reasoning)
    if (reasoning !== '') {
      state.reasoning += reasoning
      state.onDelta('reasoning', reasoning)
    }
    const text = textOfContent(delta.content)
    if (text !== '') {
      state.text += text
      state.onDelta('text', text)
    }
  })
}

async function requestAnthropic(
  route: ResolvedEdgeRoute,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  systemPrompt: string,
  signal: AbortSignal,
  state: StreamState,
): Promise<void> {
  const messages: Array<{ role: 'user' | 'assistant'; content: string }> = []
  for (const item of history) {
    const last = messages[messages.length - 1]
    if (last !== undefined && last.role === item.role) {
      last.content = `${last.content}\n\n${item.content}`
    } else {
      messages.push({ role: item.role, content: item.content })
    }
  }
  if (messages[0]?.role !== 'user') {
    messages.unshift({ role: 'user', content: history[0]?.content ?? '你好' })
  }
  const response = await fetch(completionsUrl(route.baseUrl, 'anthropic'), {
    method: 'POST',
    headers: {
      'x-api-key': route.apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
      accept: 'text/event-stream',
    },
    body: JSON.stringify({
      model: route.model,
      max_tokens: route.maxOutput ?? 4096,
      system: systemPrompt,
      messages,
      stream: true,
    }),
    signal,
  })
  if (!response.ok) {
    const raw = await response.text().catch(() => '')
    const detail = raw.slice(0, 400).replace(/\s+/g, ' ').trim()
    throw new Error(`HTTP ${response.status} ${detail}`)
  }
  let inputTokens = 0
  let outputTokens = 0
  let cacheRead = 0
  let cacheWrite = 0
  await consumeSse(response, (data) => {
    let parsed: Record<string, unknown>
    try {
      parsed = JSON.parse(data) as Record<string, unknown>
    } catch {
      return
    }
    const type = parsed.type
    if (type === 'message_start') {
      const usage = (parsed.message as { usage?: Record<string, unknown> } | undefined)?.usage
      if (usage !== undefined) {
        inputTokens = Number(usage.input_tokens ?? 0)
        outputTokens = Number(usage.output_tokens ?? 0)
        cacheRead = Number(usage.cache_read_input_tokens ?? 0)
        cacheWrite = Number(usage.cache_creation_input_tokens ?? 0)
      }
      return
    }
    if (type === 'content_block_delta') {
      const delta = parsed.delta as
        { type?: string; text?: unknown; thinking?: unknown } | undefined
      if (delta?.type === 'text_delta' && typeof delta.text === 'string') {
        state.text += delta.text
        state.onDelta('text', delta.text)
      } else if (
        (delta?.type === 'thinking_delta' || delta?.type === 'reasoning_delta') &&
        typeof delta.thinking === 'string'
      ) {
        state.reasoning += delta.thinking
        state.onDelta('reasoning', delta.thinking)
      }
      return
    }
    if (type === 'message_delta') {
      const usage = parsed.usage as Record<string, unknown> | undefined
      if (usage?.output_tokens !== undefined) {
        outputTokens = Number(usage.output_tokens ?? outputTokens)
      }
      return
    }
    if (type === 'error') {
      const error = parsed.error as { message?: unknown } | undefined
      if (typeof error?.message === 'string') throw new Error(error.message)
    }
  })
  if (inputTokens > 0 || outputTokens > 0) {
    state.usage = {
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      ...(cacheRead > 0 ? { cacheReadTokens: cacheRead } : {}),
      ...(cacheWrite > 0 ? { cacheWriteTokens: cacheWrite } : {}),
    }
  }
}

function updateFallbackTitle(ownerId: string, sessionId: string, text: string): Promise<void> {
  const title = deriveSessionTitle(text)
  if (title === '' || title === DEFAULT_SESSION_TITLE) return Promise.resolve()
  return db
    .update(holaSessions)
    .set({ title })
    .where(
      and(
        eq(holaSessions.id, sessionId),
        eq(holaSessions.ownerId, ownerId),
        eq(holaSessions.title, DEFAULT_SESSION_TITLE),
      ),
    )
    .then(() => undefined)
    .catch(() => undefined)
}

function sendNotice(emit: (frame: ChatFrame) => void, sessionId: string, notice: ChatNotice): void {
  const frame: ChatFrame = { type: 'notice', notice }
  recordLiveFrame(sessionId, frame)
  emit(frame)
}

async function persistNotice(
  ownerId: string,
  sessionId: string,
  notice: ChatNotice,
): Promise<void> {
  await appendEvent(ownerId, sessionId, { type: 'chat/notice', payload: { ...notice } })
}

/**
 * 边缘运行时的一轮流式对话；帧形状与前端 SSE 解析器保持一致。
 *
 * @param ownerId 会话归属用户
 * @param session 会话投影
 * @param text 用户输入
 * @param emit SSE 帧写出回调
 * @param options.appendUser 是否先落库用户消息
 */
export async function streamEdgeChat(
  ownerId: string,
  session: SessionLike & { title?: string; providerKind?: string | null },
  text: string,
  emit: (frame: ChatFrame) => void,
  options: {
    appendUser?: boolean
    attachments?: readonly {
      fileId?: string
      name: string
      kind?: 'file' | 'image' | 'link'
      size?: number
    }[]
  } = {},
): Promise<void> {
  const trimmed = text.trim()
  if (trimmed === '') {
    throw badRequest('消息不能为空', 'CHAT_EMPTY_MESSAGE')
  }
  const send = (frame: ChatFrame): void => {
    recordLiveFrame(session.id, frame)
    emit(frame)
  }
  send({ type: 'status', status: 'starting' })
  if (isSessionRunning(session.id)) {
    send({ type: 'error', code: 'CHAT_BUSY', message: '该会话正在回复，请稍后再发' })
    return
  }

  const slashCommand = parseSlashCommand(trimmed)
  if (slashCommand.kind === 'command' && slashCommand.command.name === 'plan') {
    const enabled = await toggleSessionPlanMode(ownerId, session.id, slashCommand.args)
    await appendEvent(ownerId, session.id, { type: 'chat/user', payload: { text: trimmed } })
    const notice: ChatNotice = {
      kind: 'command',
      status: 'done',
      title: enabled ? '已进入计划模式' : '已退出计划模式',
      detail: enabled ? '下一条回复将作为计划文档等待审阅' : '继续普通对话',
    }
    await persistNotice(ownerId, session.id, notice)
    sendNotice(emit, session.id, notice)
    send({ type: 'done' })
    clearLiveActivity(session.id)
    return
  }
  if (slashCommand.kind === 'command' && slashCommand.command.name === 'goal') {
    const parsed = parseGoalCommand(slashCommand.args)
    let goal = await readSessionGoal(session.id)
    if (parsed.action === 'set') goal = await setSessionGoal(ownerId, session.id, parsed.text)
    else if (parsed.action === 'pause')
      goal = await setSessionGoalStatus(ownerId, session.id, 'paused')
    else if (parsed.action === 'resume')
      goal = await setSessionGoalStatus(ownerId, session.id, 'active')
    else if (parsed.action === 'clear') goal = await clearSessionGoal(ownerId, session.id)
    await appendEvent(ownerId, session.id, { type: 'chat/user', payload: { text: trimmed } })
    const title =
      parsed.action === 'set'
        ? '已设置目标'
        : parsed.action === 'pause'
          ? '已暂停目标'
          : parsed.action === 'resume'
            ? '已恢复目标'
            : parsed.action === 'clear'
              ? '已清除目标'
              : '当前目标'
    const notice: ChatNotice = {
      kind: 'command',
      status: 'done',
      title,
      ...(goal.goalText === null
        ? { detail: '尚未设置目标' }
        : { detail: `${goal.goalText}${goal.goalStatus === 'paused' ? '（已暂停）' : ''}` }),
    }
    await persistNotice(ownerId, session.id, notice)
    sendNotice(emit, session.id, notice)
    send({ type: 'done' })
    clearLiveActivity(session.id)
    return
  }
  if (
    slashCommand.kind === 'command' &&
    slashCommand.command.name === 'permission' &&
    isPermissionPresetId(slashCommand.args)
  ) {
    await setSessionPermissionPreset(ownerId, session.id, slashCommand.args)
    await appendEvent(ownerId, session.id, { type: 'chat/user', payload: { text: trimmed } })
    const notice: ChatNotice = {
      kind: 'command',
      status: 'done',
      title: '已切换权限预设',
      detail: `当前权限：${slashCommand.args}`,
    }
    await persistNotice(ownerId, session.id, notice)
    sendNotice(emit, session.id, notice)
    send({ type: 'done' })
    clearLiveActivity(session.id)
    return
  }

  const active: ActiveTurn = { controller: new AbortController(), stopped: false }
  activeTurns.set(session.id, active)
  const turnController = active
  markSessionRunning(session.id, true)
  clearSessionError(session.id)

  let timedOut = false
  const timeoutSeconds = Math.max(5, env.OPENBOT_CHAT_TIMEOUT_SECONDS)
  let timer: ReturnType<typeof setTimeout> | undefined
  // 空闲超时：每次模型增量都重置计时，避免长回答/长任务被整轮总时长误杀。
  const armTimeout = (): void => {
    if (timer !== undefined) clearTimeout(timer)
    timer = setTimeout(() => {
      timedOut = true
      active.controller.abort()
    }, timeoutSeconds * 1000)
  }
  armTimeout()

  const persist = (type: string, payload: Record<string, unknown>): Promise<unknown> =>
    appendEvent(ownerId, session.id, { type, payload }).catch(() => undefined)

  try {
    const attachments = options.attachments ?? []
    if (options.appendUser !== false) {
      await appendEvent(ownerId, session.id, {
        type: 'chat/user',
        payload: {
          text: trimmed,
          ...(attachments.length === 0 ? {} : { attachments }),
        },
      })
      if (session.title === undefined || session.title === DEFAULT_SESSION_TITLE) {
        await updateFallbackTitle(ownerId, session.id, trimmed)
      }
    }

    const route = await resolveForSession(ownerId, session)
    if (route === undefined) {
      const copy = friendlyChatError('no api key')
      markSessionError(session.id, copy)
      await persist('chat/error', { ...copy })
      send({ type: 'error', ...copy })
      return
    }

    // 重新读取最新事件以构造完整上下文，避免沿用过期会话投影。
    const page = await listChatMessages(ownerId, session, { limit: 200 })
    let history = page.messages
      .filter(
        (item): item is typeof item & { role: 'user' | 'assistant' } =>
          (item.role === 'user' || item.role === 'assistant') && item.text.trim() !== '',
      )
      .map((item) => ({ role: item.role, content: item.text }))
    if (options.appendUser === false) {
      const lastUserIndex = history.findLastIndex((item) => item.role === 'user')
      if (lastUserIndex >= 0) history = history.slice(0, lastUserIndex + 1)
    }
    if (history.length === 0) {
      history = [{ role: 'user', content: trimmed }]
    }
    if (options.appendUser !== false && attachments.length > 0) {
      const last = history[history.length - 1]
      if (last !== undefined) {
        last.content = `${last.content}\n\n[附件]\n${attachments
          .map((item) => `- ${item.name} (${item.kind ?? 'file'})`)
          .join('\n')}`
      }
    }

    const goal = await readSessionGoal(session.id)
    const planMode = await getSessionPlanMode(session.id)
    const systemPrompt = [
      '你是 Hola 云端 AI 助手，请用简体中文清晰、准确地回答用户。',
      ...(goal.goalStatus === 'active' && goal.goalText !== null && goal.goalText !== ''
        ? [`当前会话的长期目标：${goal.goalText}`]
        : []),
      ...(planMode ? ['当前处于计划模式：请先给出可审阅的实施方案，不要直接执行修改。'] : []),
    ].join('\n')

    const state: StreamState = {
      text: '',
      reasoning: '',
      model: route.model,
      usage: undefined,
      onDelta: (kind, chunk) => {
        if (active.stopped) return
        armTimeout()
        send(
          kind === 'text'
            ? { type: 'assistant-delta', text: chunk }
            : { type: 'reasoning-delta', text: chunk },
        )
      },
    }

    if (route.kind === 'anthropic') {
      await requestAnthropic(route, history, systemPrompt, active.controller.signal, state)
    } else {
      await requestOpenAiCompatible(route, history, systemPrompt, active.controller.signal, state)
    }

    if (active.stopped) {
      if (state.text !== '') {
        await persist('chat/assistant', {
          text: state.text,
          model: route.model,
          ...(state.usage === undefined ? {} : { usage: state.usage }),
        })
        send({
          type: 'assistant',
          text: state.text,
          model: route.model,
          ...(state.usage === undefined ? {} : { usage: state.usage }),
        })
      }
      await persist('chat/stop', { reason: 'user' })
      send({ type: 'stopped' })
      return
    }

    if (state.reasoning !== '') {
      await persist('chat/reasoning', { text: state.reasoning })
      send({ type: 'reasoning', text: state.reasoning })
    }
    if (state.text.trim() === '') {
      throw new Error('模型未返回内容')
    }
    await persist('chat/assistant', {
      text: state.text,
      model: route.model,
      ...(state.usage === undefined ? {} : { usage: state.usage }),
    })
    send({
      type: 'assistant',
      text: state.text,
      model: route.model,
      ...(state.usage === undefined ? {} : { usage: state.usage }),
    })

    if (planMode) {
      await saveSessionPlan(ownerId, session.id, state.text.trim())
      const notice: ChatNotice = {
        kind: 'command',
        status: 'done',
        title: '计划已提交审阅',
        detail: '请在右侧栏审阅计划，可批准、驳回或忽略',
      }
      await persistNotice(ownerId, session.id, notice)
      sendNotice(emit, session.id, notice)
    }
    send({ type: 'done' })
  } catch (caught) {
    if (active.stopped && !timedOut) {
      await persist('chat/stop', { reason: 'user' })
      send({ type: 'stopped' })
    } else {
      const raw = caught instanceof Error ? (timedOut ? 'timeout' : caught.message) : '会话失败'
      const copy = friendlyChatError(raw)
      if (copy.code !== 'CHAT_TIMEOUT') markSessionError(session.id, copy)
      await persist('chat/error', { ...copy })
      send({ type: 'error', ...copy })
    }
  } finally {
    if (timer !== undefined) clearTimeout(timer)
    if (activeTurns.get(session.id) === turnController) activeTurns.delete(session.id)
    markSessionRunning(session.id, false)
    clearLiveActivity(session.id)
  }
}

/** 停止正在生成的边缘回合；没有活动回合时返回 false。 */
export function stopEdgeChat(sessionId: string): boolean {
  const active = activeTurns.get(sessionId)
  if (active === undefined) return false
  active.stopped = true
  active.controller.abort()
  return true
}

/** 注册覆盖原有 DSH 版本的云端对话路由。 */
export async function edgeChatRoutes(app: EdgeApp): Promise<void> {
  const auth = app.authenticateUser as (request: EdgeRequest, reply: EdgeReply) => Promise<void>
  app.addHook('preHandler', auth)

  app.get(API_ROUTES.chat.path.commands, async () => ({ commands: CHAT_COMMANDS }))

  app.get(API_ROUTES.chat.path.sessionJobs, async (request) => {
    const { id } = request.params as { id: string }
    const session = await getSession(ownerIdOf(request), id)
    return { jobs: await listSessionJobs(session.id) }
  })

  app.get(API_ROUTES.chat.path.sessionSubagents, async (request) => {
    const { id } = request.params as { id: string }
    const session = await getSession(ownerIdOf(request), id)
    return { subagents: await listSessionSubagents(session.id) }
  })

  app.get(API_ROUTES.chat.path.sessionFeedback, async (request) => {
    const { id } = request.params as { id: string }
    const session = await getSession(ownerIdOf(request), id)
    return { feedback: await listFeedback(session.id) }
  })

  app.post(API_ROUTES.chat.path.sessionFeedback, async (request, reply) => {
    const ownerId = ownerIdOf(request)
    const { id } = request.params as { id: string }
    const session = await getSession(ownerId, id)
    const input = parseInput(FeedbackSchema, request.body)
    return reply.code(201).send({ feedback: await createFeedback(ownerId, session.id, input) })
  })

  app.get(API_ROUTES.chat.path.sessionApprovals, async (request) => {
    const { id } = request.params as { id: string }
    const session = await getSession(ownerIdOf(request), id)
    return { approvals: listPendingApprovals(session.id) }
  })

  app.post(API_ROUTES.chat.path.sessionApproval, async (request) => {
    const ownerId = ownerIdOf(request)
    const { id, approvalId } = request.params as { id: string; approvalId: string }
    const session = await getSession(ownerId, id)
    const input = request.body as { decision?: unknown }
    const decision = input?.decision === 'rejected' ? 'rejected' : 'approved'
    if (!resolveApproval(session.id, approvalId, decision)) {
      throw notFound('审批不存在或已处理', 'CHAT_APPROVAL_NOT_FOUND')
    }
    return { resolved: true, decision }
  })

  app.get(API_ROUTES.chat.path.sessionQuestions, async (request) => {
    const { id } = request.params as { id: string }
    const session = await getSession(ownerIdOf(request), id)
    return { questions: listPendingQuestions(session.id) }
  })

  app.post(API_ROUTES.chat.path.sessionQuestion, async (request) => {
    const ownerId = ownerIdOf(request)
    const { id, questionId } = request.params as { id: string; questionId: string }
    const session = await getSession(ownerId, id)
    const input = request.body as {
      answers?: Array<{ questionId: string; selected?: string[]; text?: string; skipped?: boolean }>
    }
    if (!Array.isArray(input?.answers)) {
      throw badRequest('Invalid request payload', 'VALIDATION_ERROR')
    }
    const result = answerQuestion(
      session.id,
      questionId,
      input.answers.map((item) => ({
        questionId: item.questionId,
        selected: item.selected ?? [],
        ...(item.text === undefined ? {} : { text: item.text }),
        ...(item.skipped === undefined ? {} : { skipped: item.skipped }),
      })),
    )
    if (result === null) throw notFound('提问不存在或已处理', 'CHAT_QUESTION_NOT_FOUND')
    return { resolved: true, expired: result.expired }
  })

  app.post(API_ROUTES.chat.path.sessionQuestionHold, async (request) => {
    const ownerId = ownerIdOf(request)
    const { id, questionId } = request.params as { id: string; questionId: string }
    const session = await getSession(ownerId, id)
    const question = holdQuestion(session.id, questionId)
    if (question === null) throw notFound('提问不存在或已过期', 'CHAT_QUESTION_NOT_FOUND')
    return { question }
  })

  app.post(API_ROUTES.chat.path.sessionStop, async (request) => {
    const { id } = request.params as { id: string }
    const session = await getSession(ownerIdOf(request), id)
    return { stopped: stopEdgeChat(session.id) }
  })

  app.get(API_ROUTES.chat.path.sessionMessages, async (request) => {
    const { id } = request.params as { id: string }
    const query = request.query as { before?: string; limit?: string }
    const session = await getSession(ownerIdOf(request), id)
    return listChatMessages(ownerIdOf(request), session, {
      ...(query.before === undefined ? {} : { before: Number(query.before) }),
      ...(query.limit === undefined ? {} : { limit: Number(query.limit) }),
    })
  })

  app.get(API_ROUTES.chat.path.sessionLive, async (request) => {
    const { id } = request.params as { id: string }
    const session = await getSession(ownerIdOf(request), id)
    return { live: liveActivity(session.id) }
  })

  app.post(API_ROUTES.chat.path.sessionMessages, async (request, reply) => {
    const ownerId = ownerIdOf(request)
    const { id } = request.params as { id: string }
    const session = await getSession(ownerId, id)
    const input = parseInput(SendChatMessageSchema, request.body)
    const route = await resolveForSession(ownerId, session)
    if (route === undefined) {
      throw badRequest(
        '尚未配置可用的模型，请先在设置中配置供应商与密钥',
        'CHAT_MODEL_UNCONFIGURED',
      )
    }
    const options = input.attachments === undefined ? {} : { attachments: input.attachments }
    await streamSse(request, reply, (emit) =>
      streamEdgeChat(ownerId, session, input.text, emit, options),
    )
  })

  app.post(API_ROUTES.chat.path.sessionRegenerate, async (request, reply) => {
    const ownerId = ownerIdOf(request)
    const { id } = request.params as { id: string }
    const session = await getSession(ownerId, id)
    const text = await lastUserText(session.id)
    if (text === null) throw badRequest('没有可重新生成的消息', 'CHAT_NOTHING_TO_REGENERATE')
    const route = await resolveForSession(ownerId, session)
    if (route === undefined) {
      throw badRequest(
        '尚未配置可用的模型，请先在设置中配置供应商与密钥',
        'CHAT_MODEL_UNCONFIGURED',
      )
    }
    await streamSse(request, reply, (emit) =>
      streamEdgeChat(ownerId, session, text, emit, { appendUser: false }),
    )
  })
}

async function streamSse(
  request: EdgeRequest,
  reply: EdgeReply,
  run: (emit: (frame: ChatFrame) => void) => Promise<void>,
): Promise<void> {
  reply.hijack()
  const origin = request.headers.origin
  reply.raw.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
    ...(origin === undefined
      ? {}
      : {
          'access-control-allow-origin': origin,
          'access-control-allow-credentials': 'true',
          vary: 'Origin',
        }),
  })
  reply.raw.flushHeaders?.()

  let closed = false
  reply.raw.on('close', () => {
    closed = true
  })
  const emit = (frame: ChatFrame): void => {
    if (closed || reply.raw.writableEnded) return
    reply.raw.write(`data: ${JSON.stringify(frame)}\n\n`)
  }
  try {
    await run(emit)
  } catch (caught) {
    const copy = friendlyChatError(caught instanceof Error ? caught.message : '会话失败')
    emit({ type: 'error', ...copy })
  } finally {
    if (!reply.raw.writableEnded) reply.raw.end()
  }
}
