/**
 * @name openbot.assets.market.test.ts
 * @description 自动化测试：skills.sh / Official MCP Registry 市场搜索与一键导入。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { access, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'

import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { db } from '@common/database/client.js'
import { mcpServers, skills, users } from '@common/database/schema.js'
import { ensureUserDshHome } from '@widget/host/host.service.js'
import { assetCapabilities } from '@widget/openbot/assets/asset.runtime.js'
import { buildMarketMcpItem } from '@widget/openbot/assets/market.mcp.js'
import { clearMarketCache } from '@widget/openbot/assets/market.http.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'

const PREFIX = `market-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let token: string
let ownerId: string

function bearer(): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}@colax.market.test`,
      password: 'password-123',
      displayName: 'Market Tester',
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  ownerId = body.user.id as string
  token = body.tokens.accessToken as string
})

afterEach(() => {
  vi.unstubAllGlobals()
  clearMarketCache()
})

afterAll(async () => {
  await db.delete(skills).where(inArray(skills.ownerId, [ownerId]))
  await db.delete(mcpServers).where(inArray(mcpServers.ownerId, [ownerId]))
  await db.delete(users).where(inArray(users.id, [ownerId]))
  const home = await ensureUserDshHome(ownerId).catch(() => undefined)
  if (home !== undefined) await rm(home, { recursive: true, force: true })
  await app.close()
  await closeTestDatabase()
})

describe('skills.sh 市场', () => {
  it('搜索 skills.sh 并返回规范化结果与参数校验', async () => {
    const seen: string[] = []
    vi.stubGlobal('fetch', async (input: string | URL | Request) => {
      const url = new URL(String(input))
      seen.push(url.toString())
      expect(url.hostname).toBe('skills.sh')
      expect(url.pathname).toBe('/api/search')
      expect(url.searchParams.get('q')).toBe('pdf')
      expect(url.searchParams.get('limit')).toBe('10')
      return jsonResponse({
        query: 'pdf',
        skills: [
          {
            id: 'anthropics/skills/pdf',
            source: 'anthropics/skills',
            skillId: 'pdf',
            name: 'pdf',
            installs: 259516,
          },
        ],
      })
    })
    const response = await app.inject({
      method: 'GET',
      url: '/openbot/assets/market/skills/search?q=pdf&limit=10',
      headers: bearer(),
    })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      query: 'pdf',
      items: [
        {
          id: 'anthropics/skills/pdf',
          source: 'anthropics/skills',
          skillId: 'pdf',
          name: 'pdf',
          installs: 259516,
          url: 'https://skills.sh/anthropics/skills/pdf',
        },
      ],
    })
    expect(seen).toHaveLength(1)

    const tooShort = await app.inject({
      method: 'GET',
      url: '/openbot/assets/market/skills/search?q=p',
      headers: bearer(),
    })
    expect(tooShort.statusCode).toBe(400)

    vi.stubGlobal('fetch', async () => jsonResponse({ message: 'boom' }, 500))
    clearMarketCache()
    const failed = await app.inject({
      method: 'GET',
      url: '/openbot/assets/market/skills/search?q=other',
      headers: bearer(),
    })
    expect(failed.statusCode).toBe(502)
    expect(failed.json().error.code).toBe('MARKET_UPSTREAM_FAILED')
  })

  it('一键导入 skills.sh 技能：解析 SKILL.md 与附属文件、落库并同步运行时', async () => {
    const skillName = `market-pdf-${PREFIX.replace(/[^a-z0-9]/g, '').slice(-8)}`
    const skillText = `---\nname: ${skillName}\ndescription: 市场导入的 PDF 技能\nversion: 1.0.0\n---\n\n按市场技能处理 PDF。`
    const seenUrls: string[] = []
    vi.stubGlobal('fetch', async (input: string | URL | Request) => {
      const url = new URL(String(input))
      seenUrls.push(url.toString())
      if (url.hostname === 'api.github.com') {
        expect(url.pathname).toBe('/repos/acme/skills/git/trees/HEAD')
        return jsonResponse({
          truncated: false,
          tree: [
            { path: 'skills/demo-skill', type: 'tree' },
            { path: 'skills/demo-skill/SKILL.md', type: 'blob', size: skillText.length },
            {
              path: 'skills/demo-skill/references/guide.md',
              type: 'blob',
              size: 12,
            },
            { path: 'skills/other/SKILL.md', type: 'blob', size: 10 },
          ],
        })
      }
      if (url.hostname === 'raw.githubusercontent.com') {
        expect(url.pathname.startsWith('/acme/skills/HEAD/skills/demo-skill/')).toBe(true)
        if (url.pathname.endsWith('SKILL.md')) {
          return new Response(skillText, { status: 200 })
        }
        if (url.pathname.endsWith('references/guide.md')) {
          return new Response('参考指南内容', { status: 200 })
        }
      }
      throw new Error(`unexpected fetch ${url.toString()}`)
    })
    const imported = await app.inject({
      method: 'POST',
      url: '/openbot/assets/market/skills/import',
      headers: bearer(),
      payload: { id: 'acme/skills/demo-skill' },
    })
    expect(imported.statusCode).toBe(201)
    const skill = imported.json().skill as {
      id: string
      name: string
      source: string
      sourceUrl: string
      status: string
      manifest: {
        metadata: Record<string, unknown>
        files: Array<{ path: string; content: string }>
      }
    }
    expect(skill.name).toBe(skillName)
    expect(skill.source).toBe('registry')
    expect(skill.sourceUrl).toBe('https://skills.sh/acme/skills/demo-skill')
    expect(skill.status).toBe('installed')
    expect(skill.manifest.metadata).toMatchObject({
      market: 'skills.sh',
      marketId: 'acme/skills/demo-skill',
    })
    expect(skill.manifest.files).toEqual([{ path: 'references/guide.md', content: '参考指南内容' }])
    const home = await ensureUserDshHome(ownerId)
    expect(await exists(join(home, 'skills', skillName, 'SKILL.md'))).toBe(true)
    expect(await readFile(join(home, 'skills', skillName, 'references', 'guide.md'), 'utf8')).toBe(
      '参考指南内容',
    )
    expect(seenUrls.some((url) => url.includes('/skills/demo-skill/references/guide.md'))).toBe(
      true,
    )

    const duplicate = await app.inject({
      method: 'POST',
      url: '/openbot/assets/market/skills/import',
      headers: bearer(),
      payload: { id: 'acme/skills/demo-skill' },
    })
    expect(duplicate.statusCode).toBe(409)
    expect(duplicate.json().error.code).toBe('SKILL_NAME_TAKEN')

    const invalid = await app.inject({
      method: 'POST',
      url: '/openbot/assets/market/skills/import',
      headers: bearer(),
      payload: { id: 'not-valid-id' },
    })
    expect(invalid.statusCode).toBe(400)
    expect(invalid.json().error.code).toBe('MARKET_SKILL_ID_INVALID')

    clearMarketCache()
    vi.stubGlobal('fetch', async (input: string | URL | Request) => {
      const url = new URL(String(input))
      if (url.hostname === 'api.github.com') {
        return jsonResponse({ tree: [] })
      }
      throw new Error(`unexpected fetch ${url.toString()}`)
    })
    const missing = await app.inject({
      method: 'POST',
      url: '/openbot/assets/market/skills/import',
      headers: bearer(),
      payload: { id: 'acme/skills/not-there' },
    })
    expect(missing.statusCode).toBe(404)
    expect(missing.json().error.code).toBe('MARKET_SKILL_NOT_FOUND')
  })
})

describe('Official MCP Registry 市场', () => {
  const registryServers = [
    {
      server: {
        name: 'com.example/echo',
        description: 'Echo MCP',
        version: '0.9.0',
        remotes: [{ type: 'streamable-http', url: 'https://mcp.example.com/mcp' }],
      },
      _meta: { 'io.modelcontextprotocol.registry/official': { isLatest: false } },
    },
    {
      server: {
        name: 'com.example/echo',
        title: 'Echo MCP',
        description: 'Echo MCP',
        version: '1.0.0',
        repository: { url: 'https://github.com/example/echo' },
        websiteUrl: 'https://example.com/echo',
        remotes: [{ type: 'streamable-http', url: 'https://mcp.example.com/mcp' }],
      },
      _meta: { 'io.modelcontextprotocol.registry/official': { isLatest: true } },
    },
    {
      server: {
        name: 'ai.smithery/notion',
        description: 'Notion MCP',
        version: '2.0.0',
        remotes: [
          {
            type: 'streamable-http',
            url: 'https://server.smithery.ai/notion/mcp',
            headers: [
              {
                name: 'Authorization',
                value: 'Bearer {smithery_api_key}',
                isRequired: true,
                isSecret: true,
                description: 'Smithery token',
              },
            ],
          },
        ],
      },
    },
    {
      server: {
        name: 'io.github.test/memory',
        description: 'Memory MCP',
        version: '1.0.0',
        packages: [
          {
            registryType: 'npm',
            identifier: '@test/memory-mcp',
            version: '1.0.0',
            runtimeHint: 'npx',
            transport: { type: 'stdio' },
            runtimeArguments: [{ type: 'positional', value: '-y' }],
            environmentVariables: [{ name: 'WORKDIR', isRequired: true, description: '工作目录' }],
          },
        ],
      },
    },
    {
      server: {
        name: 'io.test/py',
        description: 'Python only',
        version: '0.1.0',
        packages: [
          {
            registryType: 'pypi',
            identifier: 'py-mcp',
            transport: { type: 'stdio' },
          },
        ],
      },
    },
  ]

  function mockRegistryFetch(): void {
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input))
      if (url.hostname === 'registry.modelcontextprotocol.io') {
        expect(url.pathname).toBe('/v0.1/servers')
        expect(url.searchParams.get('version')).toBe('latest')
        expect(url.searchParams.get('search')).toBe('test')
        return jsonResponse({ servers: registryServers, metadata: { count: 5 } })
      }
      if (url.hostname === 'mcp.example.com') {
        const method = init?.method ?? 'GET'
        if (method === 'DELETE') return new Response(null, { status: 204 })
        const payload = JSON.parse(String(init?.body ?? '{}')) as {
          id?: number
          method?: string
        }
        if (payload.id === undefined) return new Response(null, { status: 202 })
        if (payload.method === 'initialize') {
          return jsonResponse({
            jsonrpc: '2.0',
            id: payload.id,
            result: {
              protocolVersion: '2025-06-18',
              capabilities: { tools: {} },
              serverInfo: { name: 'echo', version: '1.0.0' },
            },
          })
        }
        if (payload.method === 'tools/list') {
          return jsonResponse({
            jsonrpc: '2.0',
            id: payload.id,
            result: { tools: [{ name: 'echo', description: 'Echo' }] },
          })
        }
        return jsonResponse({ jsonrpc: '2.0', id: payload.id ?? 1, result: {} })
      }
      throw new Error(`unexpected fetch ${url.toString()}`)
    })
  }

  it('搜索 Official MCP Registry：去重取最新版本、生成远程/stdio manifest 与配置提示', async () => {
    mockRegistryFetch()
    const response = await app.inject({
      method: 'GET',
      url: '/openbot/assets/market/mcp/search?q=test&limit=10',
      headers: bearer(),
    })
    expect(response.statusCode).toBe(200)
    const body = response.json() as { items: Array<Record<string, unknown>> }
    expect(body.items).toHaveLength(4)
    const byId = new Map(body.items.map((item) => [item.id as string, item]))

    const echo = byId.get('com.example/echo')
    expect(echo).toMatchObject({
      name: 'Echo MCP',
      version: '1.0.0',
      serverName: 'echo',
      installable: true,
      requiresConfig: false,
      repositoryUrl: 'https://github.com/example/echo',
    })
    expect(echo?.manifest).toMatchObject({
      serverName: 'echo',
      transport: 'streamable-http',
      url: 'https://mcp.example.com/mcp',
    })

    const notion = byId.get('ai.smithery/notion')
    if (notion === undefined) throw new Error('notion 条目缺失')
    expect(notion).toMatchObject({
      installable: true,
      requiresConfig: true,
      requiredConfigKeys: ['headers.Authorization'],
    })
    expect((notion.manifest as { headers?: Record<string, string> }).headers).toEqual({
      Authorization: '',
    })
    expect(String((notion.configHints as string[])[0])).toContain('Smithery token')

    const memory = byId.get('io.github.test/memory')
    expect(memory).toMatchObject({
      serverName: 'memory',
      installable: true,
      requiresConfig: true,
      requiredConfigKeys: ['env.WORKDIR'],
    })
    expect(memory?.manifest).toMatchObject({
      transport: 'stdio',
      command: 'npx',
      args: ['-y', '@test/memory-mcp@1.0.0'],
      env: { WORKDIR: '' },
    })

    const py = byId.get('io.test/py')
    expect(py).toMatchObject({ installable: false, manifest: null })
    expect(String(py?.unsupportedReason)).toContain('暂不支持')
  })

  it('云端能力下 stdio 包不可安装，远程 streamable-http 仍可安装', () => {
    const stdio = buildMarketMcpItem(registryServers[3]!.server, 'cloud', 'https://registry.test')
    expect(stdio).toMatchObject({
      installable: false,
      manifest: null,
    })
    expect(stdio?.unsupportedReason).toContain('云端不支持 stdio')
    const remote = buildMarketMcpItem(registryServers[1]!.server, 'cloud', 'https://registry.test')
    expect(remote).toMatchObject({ installable: true, requiresConfig: false })
    expect(assetCapabilities('cloud').transports).toEqual(['streamable-http'])
  })

  it('市场远程 MCP manifest 可直接调用统一导入接口完成探测与安装', async () => {
    mockRegistryFetch()
    const search = await app.inject({
      method: 'GET',
      url: '/openbot/assets/market/mcp/search?q=test&limit=10',
      headers: bearer(),
    })
    const items = search.json().items as Array<{
      id: string
      manifest: Record<string, unknown> | null
    }>
    const echo = items.find((item) => item.id === 'com.example/echo')
    expect(echo?.manifest).not.toBeNull()
    const imported = await app.inject({
      method: 'POST',
      url: '/openbot/assets/mcp-servers/import',
      headers: bearer(),
      payload: { source: { kind: 'inline', manifest: echo!.manifest } },
    })
    expect(imported.statusCode).toBe(201)
    expect(imported.json().mcpServer).toMatchObject({
      serverName: 'echo',
      transport: 'streamable-http',
      status: 'connected',
      toolCount: 1,
    })

    const failed = await app.inject({
      method: 'POST',
      url: '/openbot/assets/mcp-servers/import',
      headers: bearer(),
      payload: { source: { kind: 'inline', manifest: echo!.manifest } },
    })
    expect(failed.statusCode).toBe(409)
    expect(failed.json().error.code).toBe('MCP_NAME_TAKEN')

    const mcpList = await app.inject({
      method: 'GET',
      url: '/openbot/assets/mcp-servers',
      headers: bearer(),
    })
    for (const server of mcpList.json().mcpServers as Array<{ id: string }>) {
      await app.inject({
        method: 'DELETE',
        url: `/openbot/assets/mcp-servers/${server.id}`,
        headers: bearer(),
      })
    }
  })
})
