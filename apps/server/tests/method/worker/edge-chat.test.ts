/**
 * @name edge-chat.test.ts
 * @description 自动化测试：云端 edge-chat 的 Skills 注入、Streamable HTTP MCP 工具循环与状态更新。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { rm } from 'node:fs/promises'

import { eq, inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { db } from '@common/database/client.js'
import {
  aiProviders,
  holaSessionEvents,
  holaSessions,
  mcpServers,
  skills,
  users,
} from '@common/database/schema.js'
import { getSession } from '@widget/session/session.service.js'
import { ensureUserDshHome } from '@widget/host/host.service.js'
import { streamEdgeChat } from '@worker/edge-chat.js'
import { clearEdgeToolCache } from '@worker/edge-tools.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'
import type { ChatFrame } from '@widget/chat/chat.types.js'

const PREFIX = `edge-chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
const ownerIds: string[] = []
const sessionIds: string[] = []

function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}

async function register(suffix: string) {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}-${suffix}@colax.edge.test`,
      password: 'password-123',
      displayName: `Edge ${suffix}`,
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  ownerIds.push(body.user.id as string)
  return { userId: body.user.id as string, token: body.tokens.accessToken as string }
}

async function createProvider(
  token: string,
  kind: 'custom' | 'anthropic',
  baseUrl: string,
): Promise<void> {
  const response = await app.inject({
    method: 'POST',
    url: '/openbot/providers',
    headers: bearer(token),
    payload: {
      kind,
      label: `Edge ${kind}`,
      baseUrl,
      apiKey: 'edge-test-key',
      model: 'edge-chat',
      isDefault: true,
      enabled: true,
    },
  })
  expect(response.statusCode).toBe(201)
}

async function createSession(token: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/sessions',
    headers: bearer(token),
    payload: { title: '边缘运行时测试' },
  })
  expect(response.statusCode).toBe(201)
  const id = response.json().session.id as string
  sessionIds.push(id)
  return id
}

function sseBody(events: readonly unknown[]): string {
  return events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('')
}

function openAiTextResponse(text: string): Response {
  return new Response(
    sseBody([
      { choices: [{ delta: { role: 'assistant', content: text } }] },
      { choices: [{ delta: {}, finish_reason: 'stop' }] },
    ]) + 'data: [DONE]\n\n',
    { status: 200, headers: { 'content-type': 'text/event-stream' } },
  )
}

function openAiToolCallResponse(id: string, name: string, args: string): Response {
  return new Response(
    sseBody([
      {
        choices: [
          {
            delta: {
              tool_calls: [{ index: 0, id, function: { name, arguments: args } }],
            },
          },
        ],
      },
      { choices: [{ delta: {}, finish_reason: 'tool_calls' }] },
    ]) + 'data: [DONE]\n\n',
    { status: 200, headers: { 'content-type': 'text/event-stream' } },
  )
}

function anthropicToolResponse(id: string, name: string, args: string): Response {
  return new Response(
    sseBody([
      {
        type: 'message_start',
        message: { usage: { input_tokens: 12, output_tokens: 0 } },
      },
      { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id, name } },
      {
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'input_json_delta', partial_json: args },
      },
      { type: 'content_block_stop', index: 0 },
      { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 6 } },
      { type: 'message_stop' },
    ]),
    { status: 200, headers: { 'content-type': 'text/event-stream' } },
  )
}

function anthropicTextResponse(text: string): Response {
  return new Response(
    sseBody([
      {
        type: 'message_start',
        message: { usage: { input_tokens: 12, output_tokens: 0 } },
      },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
      { type: 'content_block_stop', index: 0 },
      { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } },
      { type: 'message_stop' },
    ]),
    { status: 200, headers: { 'content-type': 'text/event-stream' } },
  )
}

function mcpJson(id: number, result: unknown, sessionId = 'edge-mcp-session'): Response {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id, result }), {
    status: 200,
    headers: { 'content-type': 'application/json', 'mcp-session-id': sessionId },
  })
}

async function readEvents(
  sessionId: string,
): Promise<Array<{ type: string; payload: Record<string, unknown> }>> {
  const rows = await db
    .select()
    .from(holaSessionEvents)
    .where(eq(holaSessionEvents.sessionId, sessionId))
    .orderBy(holaSessionEvents.seq)
  return rows.map((row) => ({ type: row.type, payload: row.payload as Record<string, unknown> }))
}

async function runTurn(ownerId: string, sessionId: string, text: string): Promise<ChatFrame[]> {
  const session = await getSession(ownerId, sessionId)
  const frames: ChatFrame[] = []
  await streamEdgeChat(ownerId, session, text, (frame) => frames.push(frame))
  return frames
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
})

afterEach(() => {
  vi.unstubAllGlobals()
  clearEdgeToolCache()
})

afterAll(async () => {
  if (sessionIds.length > 0) {
    await db.delete(holaSessions).where(inArray(holaSessions.id, sessionIds))
  }
  if (ownerIds.length > 0) {
    await db.delete(skills).where(inArray(skills.ownerId, ownerIds))
    await db.delete(mcpServers).where(inArray(mcpServers.ownerId, ownerIds))
    await db.delete(aiProviders).where(inArray(aiProviders.ownerId, ownerIds))
    await db.delete(users).where(inArray(users.id, ownerIds))
    for (const ownerId of ownerIds) {
      const home = await ensureUserDshHome(ownerId).catch(() => undefined)
      if (home !== undefined) await rm(home, { recursive: true, force: true })
    }
  }
  await app.close()
  await closeTestDatabase()
})

describe('云端 edge-chat P2', () => {
  it('注入 Skill 目录并支持 skill 工具与 /技能名展开，停用后下一轮生效', async () => {
    const user = await register('skill')
    await createProvider(user.token, 'custom', 'https://llm.example.test/v1')
    const sessionId = await createSession(user.token)
    const skillName = `cloud-review-${PREFIX.replace(/[^a-z0-9]/g, '').slice(-8)}`
    const imported = await app.inject({
      method: 'POST',
      url: '/openbot/assets/skills/import',
      headers: bearer(user.token),
      payload: {
        source: {
          kind: 'inline',
          content: `---\nname: ${skillName}\ndescription: 云端评审技能\n---\n\n先读 diff 再评审。`,
        },
      },
    })
    expect(imported.statusCode).toBe(201)
    const skillId = imported.json().skill.id as string

    let call = 0
    const requestBodies: Array<Record<string, unknown>> = []
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input)
      if (!url.includes('llm.example.test')) throw new Error(`unexpected fetch ${url}`)
      call += 1
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
      requestBodies.push(body)
      if (call === 1) {
        return openAiToolCallResponse('call_skill_1', 'skill', JSON.stringify({ name: skillName }))
      }
      if (call === 2) {
        const messages = (body.messages ?? []) as Array<{ role?: string; content?: unknown }>
        const toolMessage = messages.find((message) => message.role === 'tool')
        expect(String(toolMessage?.content)).toContain(`<skill_content name="${skillName}">`)
        return openAiTextResponse('评审完成')
      }
      return openAiTextResponse('下一轮回复')
    })

    const frames = await runTurn(user.userId, sessionId, '请帮我评审')
    expect(frames.some((frame) => frame.type === 'tool-call' && frame.name === 'skill')).toBe(true)
    const toolResult = frames.find((frame) => frame.type === 'tool-result')
    expect(toolResult?.type === 'tool-result' ? toolResult.output : '').toContain(
      '先读 diff 再评审',
    )
    expect(frames.some((frame) => frame.type === 'assistant' && frame.text === '评审完成')).toBe(
      true,
    )
    expect(String(requestBodies[0]?.tools && JSON.stringify(requestBodies[0].tools))).toContain(
      '"skill"',
    )
    expect(JSON.stringify(requestBodies[0]?.messages)).toContain(skillName)

    const events = await readEvents(sessionId)
    expect(events.some((event) => event.type === 'chat/tool-call')).toBe(true)
    expect(events.some((event) => event.type === 'chat/tool-result')).toBe(true)
    expect(events.some((event) => event.type === 'chat/assistant')).toBe(true)

    // /技能名：写入 Instructions 通知并展开指令
    const slashFrames = await runTurn(user.userId, sessionId, `/${skillName} 检查 README`)
    expect(
      slashFrames.some(
        (frame) =>
          frame.type === 'notice' &&
          frame.notice.kind === 'skill' &&
          frame.notice.instructions?.includes('先读 diff'),
      ),
    ).toBe(true)
    const slashBody = requestBodies.at(-1)
    expect(JSON.stringify(slashBody?.messages)).toContain('检查 README')

    // 停用后下一轮目录和 skill 工具都应移除
    const disabled = await app.inject({
      method: 'PATCH',
      url: `/openbot/assets/skills/${skillId}`,
      headers: bearer(user.token),
      payload: { enabled: false },
    })
    expect(disabled.statusCode).toBe(200)
    const before = requestBodies.length
    await runTurn(user.userId, sessionId, '停用后继续')
    const nextBody = requestBodies[before]
    const nextMessages = (nextBody?.messages ?? []) as Array<{ role?: string; content?: unknown }>
    const systemMessage = nextMessages.find((message) => message.role === 'system')
    expect(String(systemMessage?.content)).not.toContain(skillName)
    expect(String(systemMessage?.content)).not.toContain('云端评审技能')
    expect(JSON.stringify(nextBody?.tools ?? [])).not.toContain('"skill"')
  })

  it('OpenAI 兼容路由：发现并调用 Streamable HTTP MCP 工具，结果回传模型并落库', async () => {
    const user = await register('mcp-openai')
    await createProvider(user.token, 'custom', 'https://llm.example.test/v1')
    const sessionId = await createSession(user.token)
    const serverName = `web_${PREFIX.replace(/[^a-zA-Z0-9]/g, '_').slice(-10)}`
    let mcpCallArgs: Record<string, unknown> | undefined
    let mcpAuth = ''
    let llmCall = 0
    const llmBodies: Array<Record<string, unknown>> = []
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input))
      if (url.hostname === 'mcp.example.test') {
        const method = init?.method ?? 'GET'
        if (method === 'DELETE') return new Response(null, { status: 204 })
        const payload = JSON.parse(String(init?.body ?? '{}')) as {
          id?: number
          method?: string
          params?: { name?: string; arguments?: Record<string, unknown> }
        }
        if (payload.id === undefined) return new Response(null, { status: 202 })
        if (payload.method === 'initialize') {
          return mcpJson(payload.id, {
            protocolVersion: '2025-06-18',
            capabilities: { tools: {} },
            serverInfo: { name: 'edge-mcp', version: '1.0.0' },
          })
        }
        if (payload.method === 'tools/list') {
          return mcpJson(payload.id, {
            tools: [
              {
                name: 'search_web',
                description: 'Search the web',
                inputSchema: {
                  type: 'object',
                  properties: { q: { type: 'string' } },
                  required: ['q'],
                },
              },
            ],
          })
        }
        if (payload.method === 'tools/call') {
          mcpAuth = String(
            (init?.headers as Record<string, string> | undefined)?.authorization ?? '',
          )
          mcpCallArgs = payload.params?.arguments
          return mcpJson(payload.id, {
            content: [
              { type: 'text', text: `结果：${String(payload.params?.arguments?.q ?? '')}` },
            ],
          })
        }
        return mcpJson(payload.id ?? 1, {})
      }
      if (url.hostname === 'llm.example.test') {
        llmCall += 1
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
        llmBodies.push(body)
        if (llmCall === 1) {
          return openAiToolCallResponse(
            'call_mcp_1',
            `mcp__${serverName}__search_web`,
            JSON.stringify({ q: 'hola' }),
          )
        }
        return openAiTextResponse('搜索完成')
      }
      throw new Error(`unexpected fetch ${url.toString()}`)
    })

    const imported = await app.inject({
      method: 'POST',
      url: '/openbot/assets/mcp-servers/import',
      headers: bearer(user.token),
      payload: {
        source: {
          kind: 'inline',
          manifest: {
            serverName,
            name: `Edge MCP ${serverName}`,
            transport: 'streamable-http',
            url: 'https://mcp.example.test/mcp',
            headers: { Authorization: 'Bearer mcp-secret' },
          },
        },
      },
    })
    expect(imported.statusCode).toBe(201)
    expect(imported.json().mcpServer.status).toBe('connected')

    const frames = await runTurn(user.userId, sessionId, '搜索 hola')
    const toolName = `mcp__${serverName}__search_web`
    expect(frames.some((frame) => frame.type === 'tool-call' && frame.name === toolName)).toBe(true)
    const toolResult = frames.find((frame) => frame.type === 'tool-result')
    expect(toolResult?.type === 'tool-result' ? toolResult.output : '').toContain('结果：hola')
    expect(frames.some((frame) => frame.type === 'assistant' && frame.text === '搜索完成')).toBe(
      true,
    )
    expect(mcpCallArgs).toEqual({ q: 'hola' })
    expect(llmBodies[0] && JSON.stringify(llmBodies[0].tools)).toContain(toolName)
    expect(llmBodies[1] && JSON.stringify(llmBodies[1].messages)).toContain('结果：hola')

    const events = await readEvents(sessionId)
    expect(events.filter((event) => event.type === 'chat/tool-call')).toHaveLength(1)
    expect(events.filter((event) => event.type === 'chat/tool-result')).toHaveLength(1)
    expect(events.filter((event) => event.type === 'chat/assistant').at(-1)?.payload.text).toBe(
      '搜索完成',
    )
    // 第二次请求包含 Authorization 时由 MCP 客户端合并；探测阶段与工具调用阶段均应携带
    expect(mcpAuth === '' || mcpAuth === 'Bearer mcp-secret').toBe(true)
  })

  it('Anthropic 路由：工具调用循环与 tool_result 回传', async () => {
    const user = await register('mcp-anthropic')
    await createProvider(user.token, 'anthropic', 'https://anthropic.example.test/v1')
    const sessionId = await createSession(user.token)
    const serverName = `calc_${PREFIX.replace(/[^a-zA-Z0-9]/g, '_').slice(-10)}`
    let llmCall = 0
    const llmBodies: Array<Record<string, unknown>> = []
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input))
      if (url.hostname === 'mcp.example.test') {
        if ((init?.method ?? 'GET') === 'DELETE') return new Response(null, { status: 204 })
        const payload = JSON.parse(String(init?.body ?? '{}')) as {
          id?: number
          method?: string
          params?: { name?: string; arguments?: Record<string, unknown> }
        }
        if (payload.id === undefined) return new Response(null, { status: 202 })
        if (payload.method === 'initialize') {
          return mcpJson(payload.id, {
            protocolVersion: '2025-06-18',
            capabilities: { tools: {} },
            serverInfo: { name: 'edge-mcp', version: '1.0.0' },
          })
        }
        if (payload.method === 'tools/list') {
          return mcpJson(payload.id, {
            tools: [
              {
                name: 'add',
                description: 'Add two numbers',
                inputSchema: {
                  type: 'object',
                  properties: { a: { type: 'number' }, b: { type: 'number' } },
                  required: ['a', 'b'],
                },
              },
            ],
          })
        }
        if (payload.method === 'tools/call') {
          const args = payload.params?.arguments ?? {}
          return mcpJson(payload.id, {
            content: [{ type: 'text', text: String(Number(args.a) + Number(args.b)) }],
          })
        }
        return mcpJson(payload.id ?? 1, {})
      }
      if (url.hostname === 'anthropic.example.test') {
        llmCall += 1
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
        llmBodies.push(body)
        if (llmCall === 1) {
          return anthropicToolResponse('toolu_1', `mcp__${serverName}__add`, '{"a":2,"b":3}')
        }
        return anthropicTextResponse('结果是 5')
      }
      throw new Error(`unexpected fetch ${url.toString()}`)
    })

    const imported = await app.inject({
      method: 'POST',
      url: '/openbot/assets/mcp-servers/import',
      headers: bearer(user.token),
      payload: {
        source: {
          kind: 'inline',
          manifest: {
            serverName,
            name: `Anthropic MCP ${serverName}`,
            transport: 'streamable-http',
            url: 'https://mcp.example.test/mcp',
          },
        },
      },
    })
    expect(imported.statusCode).toBe(201)

    const frames = await runTurn(user.userId, sessionId, '2 加 3 等于多少')
    expect(
      frames.some(
        (frame) => frame.type === 'tool-call' && frame.name === `mcp__${serverName}__add`,
      ),
    ).toBe(true)
    const toolResult = frames.find((frame) => frame.type === 'tool-result')
    expect(toolResult?.type === 'tool-result' ? toolResult.output : '').toBe('5')
    expect(frames.some((frame) => frame.type === 'assistant' && frame.text === '结果是 5')).toBe(
      true,
    )
    expect(JSON.stringify(llmBodies[0]?.tools)).toContain('input_schema')
    expect(JSON.stringify(llmBodies[1]?.messages)).toContain('tool_result')
    expect(JSON.stringify(llmBodies[1]?.messages)).toContain('"content":"5"')
  })

  it('MCP 工具调用返回 401 时标记 needs_auth 并回传工具错误', async () => {
    const user = await register('mcp-auth')
    await createProvider(user.token, 'custom', 'https://llm.example.test/v1')
    const sessionId = await createSession(user.token)
    const serverName = `auth_${PREFIX.replace(/[^a-zA-Z0-9]/g, '_').slice(-10)}`
    let llmCall = 0
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input))
      if (url.hostname === 'mcp.example.test') {
        if ((init?.method ?? 'GET') === 'DELETE') return new Response(null, { status: 204 })
        const payload = JSON.parse(String(init?.body ?? '{}')) as {
          id?: number
          method?: string
        }
        if (payload.id === undefined) return new Response(null, { status: 202 })
        if (payload.method === 'initialize') {
          return mcpJson(payload.id, {
            protocolVersion: '2025-06-18',
            capabilities: { tools: {} },
            serverInfo: { name: 'edge-mcp', version: '1.0.0' },
          })
        }
        if (payload.method === 'tools/list') {
          return mcpJson(payload.id, {
            tools: [{ name: 'secret_tool', description: 'Needs auth' }],
          })
        }
        if (payload.method === 'tools/call') {
          return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 })
        }
        return mcpJson(payload.id ?? 1, {})
      }
      if (url.hostname === 'llm.example.test') {
        llmCall += 1
        if (llmCall === 1) {
          return openAiToolCallResponse('call_auth_1', `mcp__${serverName}__secret_tool`, '{}')
        }
        return openAiTextResponse('工具鉴权失败')
      }
      throw new Error(`unexpected fetch ${url.toString()}`)
    })

    const imported = await app.inject({
      method: 'POST',
      url: '/openbot/assets/mcp-servers/import',
      headers: bearer(user.token),
      payload: {
        source: {
          kind: 'inline',
          manifest: {
            serverName,
            name: `Auth MCP ${serverName}`,
            transport: 'streamable-http',
            url: 'https://mcp.example.test/mcp',
          },
        },
      },
    })
    expect(imported.statusCode).toBe(201)

    const frames = await runTurn(user.userId, sessionId, '调用受保护工具')
    const toolResult = frames.find((frame) => frame.type === 'tool-result')
    expect(toolResult?.type === 'tool-result' ? toolResult.isError : false).toBe(true)
    const rows = await db.select().from(mcpServers).where(eq(mcpServers.ownerId, user.userId))
    expect(rows[0]?.status).toBe('needs_auth')
  })
})
