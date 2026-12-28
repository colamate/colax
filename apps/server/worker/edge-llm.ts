/**
 * @name edge-llm.ts
 * @description 云端会话的模型调用适配：OpenAI 兼容 / Anthropic 流式输出与工具调用回合。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ChatUsage } from '@widget/chat/chat.types.js'

/** 云端模型路由所需的最小形状。 */
export interface EdgeRouteConfig {
  readonly kind: 'openai' | 'anthropic' | 'deepseek' | 'custom'
  readonly baseUrl: string
  readonly model: string
  readonly apiKey: string
  readonly maxOutput: number | null
}

/** 传给模型的统一消息格式；tool 消息保存工具执行结果。 */
export type EdgeProviderMessage =
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string; toolCalls?: readonly EdgeToolCall[] }
  | {
      role: 'tool'
      toolCallId: string
      name: string
      content: string
      isError?: boolean
    }

/** 模型返回的一次工具调用。 */
export interface EdgeToolCall {
  readonly id: string
  readonly name: string
  readonly arguments: string
}

/** 提供给模型的工具定义。 */
export interface EdgeToolInput {
  readonly name: string
  readonly description: string
  readonly parameters: Record<string, unknown>
}

/** 单次模型回合的结果（正文、思考、工具调用与用量）。 */
export interface EdgeTurnResult {
  readonly text: string
  readonly reasoning: string
  readonly toolCalls: readonly EdgeToolCall[]
  readonly usage: ChatUsage | undefined
}

export interface EdgeTurnParams {
  readonly route: EdgeRouteConfig
  readonly messages: readonly EdgeProviderMessage[]
  readonly systemPrompt: string
  readonly tools: readonly EdgeToolInput[]
  readonly signal: AbortSignal
  readonly onDelta: (kind: 'text' | 'reasoning', chunk: string) => void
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

function completionsUrl(baseUrl: string, kind: EdgeRouteConfig['kind']): string {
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

interface OpenAiMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  tool_calls?: Array<{
    id: string
    type: 'function'
    function: { name: string; arguments: string }
  }>
  tool_call_id?: string
}

function toOpenAiMessages(
  messages: readonly EdgeProviderMessage[],
  systemPrompt: string,
): OpenAiMessage[] {
  const mapped: OpenAiMessage[] = [{ role: 'system', content: systemPrompt }]
  for (const message of messages) {
    if (message.role === 'user') {
      mapped.push({ role: 'user', content: message.content })
    } else if (message.role === 'assistant') {
      const calls = message.toolCalls ?? []
      mapped.push({
        role: 'assistant',
        content: message.content === '' ? null : message.content,
        ...(calls.length === 0
          ? {}
          : {
              tool_calls: calls.map((call) => ({
                id: call.id,
                type: 'function' as const,
                function: { name: call.name, arguments: call.arguments },
              })),
            }),
      })
    } else {
      mapped.push({ role: 'tool', content: message.content, tool_call_id: message.toolCallId })
    }
  }
  return mapped
}

function parseOpenAiToolCalls(raw: unknown): EdgeToolCall[] {
  if (!Array.isArray(raw)) return []
  const calls: EdgeToolCall[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const record = item as {
      id?: unknown
      function?: { name?: unknown; arguments?: unknown }
    }
    if (typeof record.function?.name !== 'string' || record.function.name === '') continue
    calls.push({
      id: typeof record.id === 'string' && record.id !== '' ? record.id : `call_${calls.length}`,
      name: record.function.name,
      arguments: typeof record.function?.arguments === 'string' ? record.function.arguments : '{}',
    })
  }
  return calls
}

interface PendingToolCall {
  id: string
  name: string
  arguments: string
}

async function requestOpenAiTurn(params: EdgeTurnParams): Promise<EdgeTurnResult> {
  const { route, messages, systemPrompt, tools, signal, onDelta } = params
  const body: Record<string, unknown> = {
    model: route.model,
    stream: true,
    messages: toOpenAiMessages(messages, systemPrompt),
    ...(route.maxOutput !== null ? { max_tokens: route.maxOutput } : {}),
    ...(tools.length === 0
      ? {}
      : {
          tools: tools.map((tool) => ({
            type: 'function',
            function: {
              name: tool.name,
              description: tool.description,
              parameters: tool.parameters,
            },
          })),
        }),
  }
  const response = await fetch(completionsUrl(route.baseUrl, route.kind), {
    method: 'POST',
    headers: {
      authorization: `Bearer ${route.apiKey}`,
      'content-type': 'application/json',
      accept: 'text/event-stream',
    },
    body: JSON.stringify(body),
    signal,
  })
  if (!response.ok) {
    const raw = await response.text().catch(() => '')
    const detail = raw.slice(0, 400).replace(/\s+/g, ' ').trim()
    throw new Error(`HTTP ${response.status} ${detail}`)
  }
  let text = ''
  let reasoning = ''
  let usage: ChatUsage | undefined
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('text/event-stream')) {
    const payload = (await response.json().catch(() => null)) as {
      choices?: Array<{
        message?: {
          content?: unknown
          reasoning_content?: unknown
          tool_calls?: unknown
        }
      }>
      usage?: Record<string, unknown>
      error?: { message?: string }
    } | null
    if (payload?.error?.message !== undefined) throw new Error(payload.error.message)
    const message = payload?.choices?.[0]?.message
    reasoning = textOfContent(message?.reasoning_content)
    if (reasoning !== '') onDelta('reasoning', reasoning)
    text = textOfContent(message?.content)
    if (text !== '') onDelta('text', text)
    return {
      text,
      reasoning,
      toolCalls: parseOpenAiToolCalls(message?.tool_calls),
      usage: mapUsage(payload?.usage),
    }
  }
  const pending = new Map<number, PendingToolCall>()
  await consumeSse(response, (data) => {
    if (data === '[DONE]') return
    let parsed: {
      choices?: Array<{
        delta?: {
          content?: unknown
          reasoning_content?: unknown
          reasoning?: unknown
          tool_calls?: Array<{
            index?: number
            id?: string
            function?: { name?: string; arguments?: string }
          }>
        }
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
    if (parsed.usage !== undefined) usage = mapUsage(parsed.usage) ?? usage
    const delta = parsed.choices?.[0]?.delta
    if (delta === undefined) return
    const chunkReasoning = textOfContent(delta.reasoning_content ?? delta.reasoning)
    if (chunkReasoning !== '') {
      reasoning += chunkReasoning
      onDelta('reasoning', chunkReasoning)
    }
    const chunkText = textOfContent(delta.content)
    if (chunkText !== '') {
      text += chunkText
      onDelta('text', chunkText)
    }
    if (Array.isArray(delta.tool_calls)) {
      for (const chunk of delta.tool_calls) {
        if (typeof chunk !== 'object' || chunk === null) continue
        const index = typeof chunk.index === 'number' ? chunk.index : pending.size
        const existing = pending.get(index) ?? {
          id: typeof chunk.id === 'string' ? chunk.id : `call_${index}`,
          name: '',
          arguments: '',
        }
        if (typeof chunk.id === 'string' && chunk.id !== '') existing.id = chunk.id
        if (typeof chunk.function?.name === 'string') existing.name += chunk.function.name
        if (typeof chunk.function?.arguments === 'string') {
          existing.arguments += chunk.function.arguments
        }
        pending.set(index, existing)
      }
    }
  })
  const toolCalls = [...pending.entries()]
    .toSorted((a, b) => a[0] - b[0])
    .map(([, call]) => ({
      id: call.id,
      name: call.name,
      arguments: call.arguments === '' ? '{}' : call.arguments,
    }))
    .filter((call) => call.name !== '')
  return { text, reasoning, toolCalls, usage }
}

type AnthropicBlock =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean }

function parseToolArguments(raw: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    // 参数非法时回退空对象，由服务端 schema 校验报错。
  }
  return {}
}

function buildAnthropicMessages(
  messages: readonly EdgeProviderMessage[],
): Array<{ role: 'user' | 'assistant'; content: AnthropicBlock[] }> {
  const result: Array<{ role: 'user' | 'assistant'; content: AnthropicBlock[] }> = []
  const push = (role: 'user' | 'assistant', blocks: AnthropicBlock[]): void => {
    if (blocks.length === 0) return
    const last = result[result.length - 1]
    if (last !== undefined && last.role === role) {
      last.content.push(...blocks)
    } else {
      result.push({ role, content: [...blocks] })
    }
  }
  for (const message of messages) {
    if (message.role === 'user') {
      push('user', [{ type: 'text', text: message.content }])
    } else if (message.role === 'assistant') {
      const blocks: AnthropicBlock[] = []
      if (message.content !== '') blocks.push({ type: 'text', text: message.content })
      for (const call of message.toolCalls ?? []) {
        blocks.push({
          type: 'tool_use',
          id: call.id,
          name: call.name,
          input: parseToolArguments(call.arguments),
        })
      }
      push('assistant', blocks)
    } else {
      push('user', [
        {
          type: 'tool_result',
          tool_use_id: message.toolCallId,
          content: message.content,
          ...(message.isError === true ? { is_error: true } : {}),
        },
      ])
    }
  }
  if (result[0]?.role !== 'user') {
    result.unshift({ role: 'user', content: [{ type: 'text', text: '你好' }] })
  }
  return result
}

interface PendingAnthropicBlock {
  type: 'text' | 'thinking' | 'tool_use'
  id?: string
  name?: string
  arguments: string
}

async function requestAnthropicTurn(params: EdgeTurnParams): Promise<EdgeTurnResult> {
  const { route, messages, systemPrompt, tools, signal, onDelta } = params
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
      messages: buildAnthropicMessages(messages),
      ...(tools.length === 0
        ? {}
        : {
            tools: tools.map((tool) => ({
              name: tool.name,
              description: tool.description,
              input_schema: tool.parameters,
            })),
          }),
      stream: true,
    }),
    signal,
  })
  if (!response.ok) {
    const raw = await response.text().catch(() => '')
    const detail = raw.slice(0, 400).replace(/\s+/g, ' ').trim()
    throw new Error(`HTTP ${response.status} ${detail}`)
  }
  let text = ''
  let reasoning = ''
  let usage: ChatUsage | undefined
  const toolBlocks = new Map<number, PendingAnthropicBlock>()
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('text/event-stream')) {
    const payload = (await response.json().catch(() => null)) as {
      content?: Array<{
        type?: unknown
        text?: unknown
        thinking?: unknown
        id?: unknown
        name?: unknown
        input?: unknown
      }>
      usage?: Record<string, unknown>
      error?: { message?: string }
    } | null
    if (payload?.error?.message !== undefined) throw new Error(payload.error.message)
    for (const block of payload?.content ?? []) {
      if (block.type === 'text' && typeof block.text === 'string') {
        text += block.text
        onDelta('text', block.text)
      } else if (
        (block.type === 'thinking' || block.type === 'reasoning') &&
        typeof block.thinking === 'string'
      ) {
        reasoning += block.thinking
        onDelta('reasoning', block.thinking)
      } else if (block.type === 'tool_use' && typeof block.name === 'string') {
        toolBlocks.set(toolBlocks.size, {
          type: 'tool_use',
          id: typeof block.id === 'string' ? block.id : `call_${toolBlocks.size}`,
          name: block.name,
          arguments: JSON.stringify(block.input ?? {}),
        })
      }
    }
    const input = Number(payload?.usage?.input_tokens ?? Number.NaN)
    const output = Number(payload?.usage?.output_tokens ?? Number.NaN)
    usage =
      Number.isFinite(input) || Number.isFinite(output)
        ? {
            inputTokens: Number.isFinite(input) ? input : 0,
            outputTokens: Number.isFinite(output) ? output : 0,
            totalTokens:
              (Number.isFinite(input) ? input : 0) + (Number.isFinite(output) ? output : 0),
          }
        : undefined
    return { text, reasoning, toolCalls: collectAnthropicToolCalls(toolBlocks), usage }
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
    const index = typeof parsed.index === 'number' ? parsed.index : 0
    if (type === 'message_start') {
      const startUsage = (parsed.message as { usage?: Record<string, unknown> } | undefined)?.usage
      if (startUsage !== undefined) {
        inputTokens = Number(startUsage.input_tokens ?? 0)
        outputTokens = Number(startUsage.output_tokens ?? 0)
        cacheRead = Number(startUsage.cache_read_input_tokens ?? 0)
        cacheWrite = Number(startUsage.cache_creation_input_tokens ?? 0)
      }
      return
    }
    if (type === 'content_block_start') {
      const block = parsed.content_block as
        { type?: string; id?: unknown; name?: unknown } | undefined
      if (block?.type === 'tool_use' && typeof block.name === 'string') {
        toolBlocks.set(index, {
          type: 'tool_use',
          id: typeof block.id === 'string' ? block.id : `call_${index}`,
          name: block.name,
          arguments: '',
        })
      } else if (block?.type === 'thinking' || block?.type === 'reasoning') {
        toolBlocks.set(index, { type: 'thinking', arguments: '' })
      }
      return
    }
    if (type === 'content_block_delta') {
      const delta = parsed.delta as
        { type?: string; text?: unknown; thinking?: unknown; partial_json?: unknown } | undefined
      if (delta?.type === 'text_delta' && typeof delta.text === 'string') {
        text += delta.text
        onDelta('text', delta.text)
      } else if (
        (delta?.type === 'thinking_delta' || delta?.type === 'reasoning_delta') &&
        typeof delta.thinking === 'string'
      ) {
        reasoning += delta.thinking
        onDelta('reasoning', delta.thinking)
      } else if (delta?.type === 'input_json_delta' && typeof delta.partial_json === 'string') {
        const block = toolBlocks.get(index)
        if (block !== undefined) block.arguments += delta.partial_json
      }
      return
    }
    if (type === 'message_delta') {
      const deltaUsage = parsed.usage as Record<string, unknown> | undefined
      if (deltaUsage?.output_tokens !== undefined) {
        outputTokens = Number(deltaUsage.output_tokens ?? outputTokens)
      }
      return
    }
    if (type === 'error') {
      const error = parsed.error as { message?: unknown } | undefined
      if (typeof error?.message === 'string') throw new Error(error.message)
    }
  })
  if (inputTokens > 0 || outputTokens > 0) {
    usage = {
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      ...(cacheRead > 0 ? { cacheReadTokens: cacheRead } : {}),
      ...(cacheWrite > 0 ? { cacheWriteTokens: cacheWrite } : {}),
    }
  }
  return { text, reasoning, toolCalls: collectAnthropicToolCalls(toolBlocks), usage }
}

function collectAnthropicToolCalls(
  blocks: ReadonlyMap<number, PendingAnthropicBlock>,
): EdgeToolCall[] {
  const calls: EdgeToolCall[] = []
  for (const [, block] of [...blocks.entries()].toSorted((a, b) => a[0] - b[0])) {
    if (block.type !== 'tool_use' || block.name === undefined) continue
    calls.push({
      id: block.id ?? `call_${calls.length}`,
      name: block.name,
      arguments: block.arguments === '' ? '{}' : block.arguments,
    })
  }
  return calls
}

/**
 * 发送一次模型请求（支持流式正文与工具调用），供云端对话工具循环调用。
 *
 * @param params 路由、消息、工具定义、系统提示与流式回调
 * @returns 本次模型回合的正文、思考、工具调用与用量
 */
export async function requestEdgeTurn(params: EdgeTurnParams): Promise<EdgeTurnResult> {
  if (params.route.kind === 'anthropic') {
    return requestAnthropicTurn(params)
  }
  return requestOpenAiTurn(params)
}
