/**
 * @name providers.test.ts
 * @description 自动化测试：/openbot/providers
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { like } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '../../../../../../src/servers/common/database/client.js'
import { users } from '../../../../../../src/servers/common/database/schema.js'
import {
  buildTestApp,
  closeTestDatabase,
  prepareDatabase,
} from '../../../../../support/database.js'
import { resolveChatProvider } from '../../../../../../src/servers/widgets/openbot/providers/providers.service.js'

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

  it('seeds the model directory from the default model and keeps it first', async () => {
    const token = await register('provider-models')

    const created = await createProvider(token, {
      kind: 'custom',
      label: '多模型网关',
      baseUrl: 'http://127.0.0.1:9/v1',
      models: ['b-model', 'a-model', 'b-model'],
    })
    expect(created.statusCode).toBe(201)
    // 去重保序；默认模型缺省（custom 无默认）时目录即所给顺序
    expect(created.json().provider.models.map((item: { model: string }) => item.model)).toEqual([
      'b-model',
      'a-model',
    ])

    const withDefault = await createProvider(token, {
      kind: 'deepseek',
      label: 'DeepSeek',
      model: 'deepseek-chat',
      models: ['deepseek-reasoner'],
    })
    expect(withDefault.statusCode).toBe(201)
    // 显式默认模型不在目录时自动补到首位
    expect(withDefault.json().provider.models.map((item: { model: string }) => item.model)).toEqual(
      ['deepseek-chat', 'deepseek-reasoner'],
    )
  })

  it('replaces the directory on update and merges a renamed default model', async () => {
    const token = await register('provider-models-update')

    const created = await createProvider(token, {
      kind: 'custom',
      label: '网关',
      baseUrl: 'http://127.0.0.1:9/v1',
      model: 'm1',
    })
    const id = created.json().provider.id as string
    expect(created.json().provider.models.map((item: { model: string }) => item.model)).toEqual([
      'm1',
    ])

    const replaced = await app.inject({
      method: 'PATCH',
      url: `/openbot/providers/${id}`,
      headers: bearer(token),
      payload: { models: ['m2', 'm3'] },
    })
    expect(replaced.statusCode).toBe(200)
    expect(replaced.json().provider.models.map((item: { model: string }) => item.model)).toEqual([
      'm2',
      'm3',
    ])

    const renamed = await app.inject({
      method: 'PATCH',
      url: `/openbot/providers/${id}`,
      headers: bearer(token),
      payload: { model: 'm9' },
    })
    expect(renamed.json().provider.models.map((item: { model: string }) => item.model)).toEqual([
      'm9',
      'm2',
      'm3',
    ])
  })

  it('rejects unknown compat switches and malformed env names', async () => {
    const token = await register('provider-compat-validation')

    const unknownSwitch = await createProvider(token, {
      kind: 'custom',
      label: '网关',
      baseUrl: 'http://127.0.0.1:9/v1',
      compat: { noSuchSwitch: true },
    })
    expect(unknownSwitch.statusCode).toBe(400)

    const badEnv = await createProvider(token, {
      kind: 'custom',
      label: '网关',
      baseUrl: 'http://127.0.0.1:9/v1',
      apiKeyEnv: 'lowercase-no good',
    })
    expect(badEnv.statusCode).toBe(400)

    const ok = await createProvider(token, {
      kind: 'custom',
      label: '网关',
      baseUrl: 'http://127.0.0.1:9/v1',
      apiKeyEnv: 'COLAX_TEST_GATEWAY_KEY',
      compat: { maxTokensField: 'max_tokens', supportsDeveloperRole: false },
    })
    expect(ok.statusCode).toBe(201)
    expect(ok.json().provider.apiKeyEnv).toBe('COLAX_TEST_GATEWAY_KEY')
    expect(ok.json().provider.compat).toEqual({
      maxTokensField: 'max_tokens',
      supportsDeveloperRole: false,
    })
  })

  it('resolves keys stored-first then env, and cascades model rows on delete', async () => {
    const token = await register('provider-key-order')
    const { resolveApiKey } =
      await import('../../../../../../src/servers/widgets/openbot/providers/providers.service.js')
    const { encryptSecret } =
      await import('../../../../../../src/servers/common/libs/provider-cipher.js')
    process.env.COLAX_TEST_ORDER_KEY = 'env-key'
    try {
      expect(
        resolveApiKey({
          apiKeyCipher: encryptSecret('stored'),
          apiKeyEnv: 'COLAX_TEST_ORDER_KEY',
        } as never),
      ).toBe('stored')
      expect(
        resolveApiKey({ apiKeyCipher: null, apiKeyEnv: 'COLAX_TEST_ORDER_KEY' } as never),
      ).toBe('env-key')
      expect(resolveApiKey({ apiKeyCipher: null, apiKeyEnv: null } as never)).toBeUndefined()
    } finally {
      delete process.env.COLAX_TEST_ORDER_KEY
    }

    const created = await createProvider(token, {
      kind: 'custom',
      label: '待删',
      baseUrl: 'http://127.0.0.1:9/v1',
      models: ['x', 'y'],
    })
    const id = created.json().provider.id as string
    expect(
      (
        await app.inject({
          method: 'DELETE',
          url: `/openbot/providers/${id}`,
          headers: bearer(token),
        })
      ).statusCode,
    ).toBe(204)
    const { db: testDb } = await import('../../../../../../src/servers/common/database/client.js')
    const { providerModels } =
      await import('../../../../../../src/servers/common/database/schema.js')
    const { eq } = await import('drizzle-orm')
    expect(
      await testDb.select().from(providerModels).where(eq(providerModels.providerId, id)),
    ).toEqual([])
  })

  it('writes the full model directory, compat and native anthropic wire into the patch', async () => {
    const token = await register('provider-patch')
    const me = await app.inject({ method: 'GET', url: '/me', headers: bearer(token) })
    const userId = me.json().user.id as string

    const created = await createProvider(token, {
      kind: 'anthropic',
      label: 'Anthropic 官方',
      models: ['claude-x', 'claude-y'],
      compat: { maxTokensField: 'max_tokens' },
    })
    expect(created.statusCode).toBe(201)

    const { mkdtemp, readFile } = await import('node:fs/promises')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const home = await mkdtemp(join(tmpdir(), 'colax-patch-'))
    const { resolveChatRoute } =
      await import('../../../../../../src/servers/widgets/chat/chat.route.js')
    const route = await resolveChatRoute(userId, home, {
      id: 'patch-session',
      workspaceDir: null,
      providerKind: 'anthropic',
      model: null,
      reasoningEffort: null,
      contextWindow: null,
      maxOutput: null,
    })
    expect(route.patch).toBeDefined()
    const patch = await readFile(route.patch as string, 'utf8')
    expect(patch).toContain('api: anthropic-messages')
    expect(patch).toContain('claude-x')
    expect(patch).toContain('claude-y')
    expect(patch).toContain('compat:')
    expect(patch).toContain('maxTokensField')
  })

  it('persists per-model caps and vendor id, and writes per-model context into the patch', async () => {
    const token = await register('provider-caps')
    const me = await app.inject({ method: 'GET', url: '/me', headers: bearer(token) })
    const userId = me.json().user.id as string

    const created = await createProvider(token, {
      kind: 'custom',
      label: '网关',
      baseUrl: 'http://127.0.0.1:9/v1',
      vendorId: 'moonshotai',
      models: [
        { model: 'kimi-k2.6', contextWindow: 262144 },
        { model: 'kimi-k2.5', contextWindow: 262144, maxOutput: 16384 },
      ],
    })
    expect(created.statusCode).toBe(201)
    expect(created.json().provider.vendorId).toBe('moonshotai')
    const models = created.json().provider.models as Array<{
      model: string
      contextWindow: number | null
      maxOutput: number | null
    }>
    expect(models).toEqual([
      expect.objectContaining({ model: 'kimi-k2.6', contextWindow: 262144, maxOutput: null }),
      expect.objectContaining({ model: 'kimi-k2.5', contextWindow: 262144, maxOutput: 16384 }),
    ])

    const { mkdtemp, readFile } = await import('node:fs/promises')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const home = await mkdtemp(join(tmpdir(), 'colax-patch-caps-'))
    const { resolveChatRoute } =
      await import('../../../../../../src/servers/widgets/chat/chat.route.js')
    const route = await resolveChatRoute(userId, home, {
      id: 'patch-caps-session',
      workspaceDir: null,
      providerKind: 'custom',
      model: 'kimi-k2.6',
      reasoningEffort: null,
      contextWindow: null,
      maxOutput: null,
    })
    const patch = await readFile(route.patch as string, 'utf8')
    expect(patch).toContain('contextWindow: 262144')
    expect(patch).toContain('maxTokens: 16384')
  })

  it('persists per-model enablement and input modalities', async () => {
    const token = await register('provider-modalities')
    const created = await createProvider(token, {
      kind: 'custom',
      label: '多模态网关',
      baseUrl: 'http://127.0.0.1:9/v1',
      models: [
        { model: 'vision', enabled: false, modalities: ['text', 'image'] },
        { model: 'plain' },
      ],
    })
    expect(created.statusCode).toBe(201)
    const models = created.json().provider.models as Array<{
      model: string
      enabled: boolean
      modalities: string[]
    }>
    expect(models.find((item) => item.model === 'vision')).toMatchObject({
      enabled: false,
      modalities: ['text', 'image'],
    })
    expect(models.find((item) => item.model === 'plain')).toMatchObject({
      enabled: true,
      modalities: ['text'],
    })

    const updated = await app.inject({
      method: 'PATCH',
      url: `/openbot/providers/${created.json().provider.id as string}`,
      headers: bearer(token),
      payload: {
        models: [
          { model: 'vision', enabled: true, modalities: ['text'] },
          { model: 'plain', enabled: false },
        ],
      },
    })
    expect(updated.statusCode).toBe(200)
    const next = updated.json().provider.models as Array<{
      model: string
      enabled: boolean
      modalities: string[]
    }>
    expect(next.find((item) => item.model === 'vision')).toMatchObject({
      enabled: true,
      modalities: ['text'],
    })
    expect(next.find((item) => item.model === 'plain')).toMatchObject({ enabled: false })
  })

  it('persists model prices and fills missing prices from the vendor catalog', async () => {
    const token = await register('provider-prices')

    const created = await createProvider(token, {
      kind: 'openai',
      label: 'OpenAI 报价',
      vendorId: 'openai',
      models: [
        {
          model: 'gpt-4o',
          contextWindow: 131072,
          maxOutput: 16384,
          inputPrice: 0.5,
          outputPrice: 1.25,
        },
      ],
    })
    expect(created.statusCode).toBe(201)
    const priced = (
      created.json().provider.models as Array<{
        model: string
        inputPrice: number | null
        outputPrice: number | null
      }>
    ).find((item) => item.model === 'gpt-4o')
    expect(priced).toMatchObject({ model: 'gpt-4o', inputPrice: 0.5, outputPrice: 1.25 })

    const catalogBacked = await createProvider(token, {
      kind: 'openai',
      label: 'OpenAI 目录价',
      vendorId: 'openai',
      model: 'gpt-4o-mini',
    })
    expect(catalogBacked.statusCode).toBe(201)
    const fallback = catalogBacked.json().provider.models[0] as {
      inputPrice: number | null
      outputPrice: number | null
    }
    expect(fallback.inputPrice).toBe(0.15)
    expect(fallback.outputPrice).toBe(0.6)

    const negative = await createProvider(token, {
      kind: 'custom',
      label: '坏价格',
      baseUrl: 'http://127.0.0.1:9/v1',
      models: [{ model: 'm1', inputPrice: -1 }],
    })
    expect(negative.statusCode).toBe(400)
  })
})
