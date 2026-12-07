/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { like } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../../../../src/servers/common/database/client.js'
import { users } from '../../../../../../../../src/servers/common/database/schema.js'
import {
  buildTestApp,
  closeTestDatabase,
  prepareDatabase,
} from '../../../../../../../support/database.js'
import { resolveChatProvider } from '../../../../../../../../src/servers/api/widget/module/openbot/providers/providers.service.js'

const TEST_EMAIL_DOMAIN = '@colax.providers.test'
let app: FastifyInstance

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}${TEST_EMAIL_DOMAIN}`
}

async function register(prefix: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email: uniqueEmail(prefix), password: 'password-123', displayName: prefix },
  })
  expect(response.statusCode).toBe(201)
  return response.json().tokens.accessToken as string
}

function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}

async function createProvider(token: string, payload: Record<string, unknown>) {
  return app.inject({
    method: 'POST',
    url: '/openbot/providers',
    headers: bearer(token),
    payload,
  })
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
})

afterAll(async () => {
  await db.delete(users).where(like(users.email, `%${TEST_EMAIL_DOMAIN}`))
  await app.close()
  await closeTestDatabase()
})

describe('/openbot/providers', () => {
  it('is owner-scoped and never returns the stored API key', async () => {
    const alice = await register('provider-alice')
    const bob = await register('provider-bob')

    const created = await createProvider(alice, {
      kind: 'deepseek',
      label: 'DeepSeek 主账号',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: 'sk-secret-value',
      model: 'deepseek-chat',
      contextWindow: 131072,
      maxOutput: 8192,
      reasoning: true,
      priority: 10,
      isDefault: true,
    })
    expect(created.statusCode).toBe(201)
    const body = created.json()
    const provider = body.provider
    expect(provider.id).toBeDefined()
    expect(provider.hasApiKey).toBe(true)
    expect(provider.isDefault).toBe(true)
    expect(provider.model).toBe('deepseek-chat')
    expect(JSON.stringify(body)).not.toContain('sk-secret-value')
    expect(JSON.stringify(body)).not.toContain('apiKeyCipher')

    const aliceList = await app.inject({
      method: 'GET',
      url: '/openbot/providers',
      headers: bearer(alice),
    })
    expect(aliceList.json().providers).toHaveLength(1)

    const bobList = await app.inject({
      method: 'GET',
      url: '/openbot/providers',
      headers: bearer(bob),
    })
    expect(bobList.json().providers).toHaveLength(0)

    const bobPatch = await app.inject({
      method: 'PATCH',
      url: `/openbot/providers/${provider.id as string}`,
      headers: bearer(bob),
      payload: { enabled: false },
    })
    expect(bobPatch.statusCode).toBe(404)

    const bobDelete = await app.inject({
      method: 'DELETE',
      url: `/openbot/providers/${provider.id as string}`,
      headers: bearer(bob),
    })
    expect(bobDelete.statusCode).toBe(404)
  })

  it('keeps exactly one default and allows removing a provider', async () => {
    const token = await register('provider-default')

    const first = await createProvider(token, {
      kind: 'openai',
      label: 'OpenAI',
      isDefault: true,
    })
    expect(first.statusCode).toBe(201)

    const second = await createProvider(token, {
      kind: 'custom',
      label: '兼容网关',
      baseUrl: 'http://127.0.0.1:4599/v1',
      isDefault: true,
      priority: 5,
    })
    expect(second.statusCode).toBe(201)
    const secondId = second.json().provider.id as string

    const list = await app.inject({
      method: 'GET',
      url: '/openbot/providers',
      headers: bearer(token),
    })
    const providers = list.json().providers as Array<{ id: string; isDefault: boolean }>
    expect(providers).toHaveLength(2)
    expect(providers.filter((item) => item.isDefault)).toHaveLength(1)
    expect(providers[0]?.id).toBe(secondId)

    const patched = await app.inject({
      method: 'PATCH',
      url: `/openbot/providers/${secondId}`,
      headers: bearer(token),
      payload: { model: 'gateway-chat', reasoning: false, priority: 20 },
    })
    expect(patched.statusCode).toBe(200)
    expect(patched.json().provider.model).toBe('gateway-chat')
    expect(patched.json().provider.priority).toBe(20)

    const deleted = await app.inject({
      method: 'DELETE',
      url: `/openbot/providers/${secondId}`,
      headers: bearer(token),
    })
    expect(deleted.statusCode).toBe(204)

    const remaining = await app.inject({
      method: 'GET',
      url: '/openbot/providers',
      headers: bearer(token),
    })
    expect(remaining.json().providers).toHaveLength(1)
  })

  it('resolves the default provider before a higher-priority enabled one', async () => {
    const token = await register('provider-route')
    const me = await app.inject({ method: 'GET', url: '/me', headers: bearer(token) })
    const userId = me.json().user.id as string

    const preferred = await createProvider(token, {
      kind: 'custom',
      label: '默认',
      model: 'default-model',
      isDefault: true,
      priority: 0,
    })
    expect(preferred.statusCode).toBe(201)
    const urgent = await createProvider(token, {
      kind: 'custom',
      label: '高优先级',
      model: 'priority-model',
      priority: 99,
    })
    expect(urgent.statusCode).toBe(201)

    const resolved = await resolveChatProvider(userId)
    expect(resolved?.provider.model).toBe('default-model')
    expect(resolved?.provider.isDefault).toBe(true)
  })

  it('fills DeepSeek defaults so a provider without model/baseUrl still works', async () => {
    const token = await register('provider-defaults')
    const me = await app.inject({ method: 'GET', url: '/me', headers: bearer(token) })
    const userId = me.json().user.id as string

    const created = await createProvider(token, { kind: 'deepseek', label: 'DeepSeek 默认' })
    expect(created.statusCode).toBe(201)
    expect(created.json().provider.model).toBe('deepseek-chat')
    expect(created.json().provider.baseUrl).toBe('https://api.deepseek.com/v1')

    const resolved = await resolveChatProvider(userId, 'deepseek')
    expect(resolved?.provider.kind).toBe('deepseek')
    expect(resolved?.provider.model).toBe('deepseek-chat')
  })

  it('validates the base URL and rejects unauthenticated access', async () => {
    const token = await register('provider-validation')
    const invalid = await createProvider(token, {
      kind: 'custom',
      label: '坏地址',
      baseUrl: 'ftp://example.com',
    })
    expect(invalid.statusCode).toBe(400)

    const anonymous = await app.inject({ method: 'GET', url: '/openbot/providers' })
    expect(anonymous.statusCode).toBe(401)
  })
})
