/**
 * @name chat.unconfigured.test.ts
 * @description 自动化测试：未配置模型时的聊天错误契约
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * v0.21.2 · AC-01 / AC-03 服务端错误契约
 *
 * 账号没有任何可用供应商、部署环境也没有密钥时，发送消息不得把 DSH 的英文底层
 * 错误（llm-deepseek / DEEPSEEK_API_KEY / provider route）当成用户文案返回；
 * 必须给出可识别的结构化错误码 + 中文可行动提示。
 */
import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../src/servers/common/database/client.js'
import { holaSessions, users } from '../../../../../src/servers/common/database/schema.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '../../../../support/database.js'

const PREFIX = `v0212-chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const INTERNAL_TOKENS = [
  'DEEPSEEK_API_KEY',
  'llm-deepseek',
  'deepseek-official',
  'provider route',
  'OPENBOT_CHAT_',
]

let app: FastifyInstance
let token: string
const ownerIds: string[] = []
const sessionIds: string[] = []

function bearer(): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}

interface SseFrame {
  type?: string
  code?: string
  message?: string
}

function parseFrames(body: string): SseFrame[] {
  return body
    .split('\n')
    .filter((line) => line.startsWith('data: '))
    .map((line) => {
      try {
        return JSON.parse(line.slice('data: '.length)) as SseFrame
      } catch {
        return {}
      }
    })
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  const registered = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}@colax.regress.v0212.test`,
      password: 'password-123',
      displayName: '模型可用性回归',
    },
  })
  expect(registered.statusCode).toBe(201)
  const body = registered.json()
  ownerIds.push(body.user.id)
  token = body.tokens.accessToken
})

afterAll(async () => {
  for (const sessionId of sessionIds) {
    // 删除会话会停掉对应的 SDK 运行时，避免测试结束还挂着子进程。
    await app.inject({ method: 'DELETE', url: `/sessions/${sessionId}`, headers: bearer() })
  }
  if (ownerIds.length > 0) {
    await db.delete(holaSessions).where(inArray(holaSessions.ownerId, ownerIds))
    await db.delete(users).where(inArray(users.id, ownerIds))
  }
  await app.close()
  await closeTestDatabase()
})

describe('未配置模型时的聊天错误契约', () => {
  it('不向用户返回英文底层错误，且带可识别错误码', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/sessions',
      headers: bearer(),
      payload: { title: '无模型发送回归' },
    })
    expect(created.statusCode).toBe(201)
    const sessionId = created.json().session.id as string
    sessionIds.push(sessionId)

    const response = await app.inject({
      method: 'POST',
      url: `/openbot/chat/sessions/${sessionId}/messages`,
      headers: bearer(),
      payload: { text: '你好，介绍一下你自己' },
    })

    const raw = response.body
    for (const tokenName of INTERNAL_TOKENS) {
      expect(raw, `响应里不应出现内部词「${tokenName}」`).not.toContain(tokenName)
    }

    // 允许两种正确实现：请求前置拦截返回 4xx JSON，或 SSE error 帧携带 code。
    if (response.statusCode >= 400) {
      const code = (response.json() as { error?: { code?: string } }).error?.code ?? ''
      expect(code, '4xx 必须带结构化错误码').toMatch(/CHAT_/)
      const message = (response.json() as { error?: { message?: string } }).error?.message ?? ''
      expect(message, '错误信息必须是中文').toMatch(/[\u4e00-\u9fa5]/)
      return
    }

    const errorFrame = parseFrames(raw).find((frame) => frame.type === 'error')
    expect(errorFrame, '未配置模型时应返回 error 帧或 4xx 前置错误').toBeDefined()
    expect(errorFrame?.code, 'SSE error 帧必须带稳定错误码，界面才能给「去配置」').toMatch(/CHAT_/)
    expect(errorFrame?.message ?? '', '错误帧文案必须是中文').toMatch(/[\u4e00-\u9fa5]/)
  }, 90_000)
})
