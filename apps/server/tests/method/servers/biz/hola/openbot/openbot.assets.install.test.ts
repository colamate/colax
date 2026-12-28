/**
 * @name openbot.assets.install.test.ts
 * @description 自动化测试：Skills / MCP 导入、探测、同步、状态与运行时落盘。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { access, readFile, rm } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import { join } from 'node:path'

import { inArray } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { db } from '@common/database/client.js'
import { mcpServers, skills, users } from '@common/database/schema.js'
import { ensureUserDshHome } from '@widget/host/host.service.js'
import { buildTestApp, closeTestDatabase, prepareDatabase } from '@support/database.js'

const PREFIX = `openbot-assets-install-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

let app: FastifyInstance
let tokenA: string
let tokenB: string
const ownerIds: string[] = []

const SKILL_MD = `---
name: install-demo
description: 导入测试技能
version: 1.0.0
---

按步骤执行安装验证。
`

const MCP_FIXTURE_SCRIPT = `
let buffer = ''
process.stdin.on('data', (chunk) => {
  buffer += chunk.toString('utf8')
  let idx = buffer.indexOf('\\n')
  while (idx >= 0) {
    const line = buffer.slice(0, idx).trim()
    buffer = buffer.slice(idx + 1)
    if (line) {
      const msg = JSON.parse(line)
      if (msg.id !== undefined) {
        let result = {}
        if (msg.method === 'initialize') {
          result = { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'fixture', version: '1.0.0' } }
        } else if (msg.method === 'tools/list') {
          result = { tools: [{ name: 'echo', description: 'Echo input' }] }
        }
        process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }) + '\\n')
      }
    }
    idx = buffer.indexOf('\\n')
  }
})
`

function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` }
}

async function register(suffix: string) {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: `${PREFIX}-${suffix}@colax.openbot.qa.test`,
      password: 'password-123',
      displayName: `Assets Install ${suffix}`,
    },
  })
  expect(response.statusCode).toBe(201)
  const body = response.json()
  return { userId: body.user.id as string, token: body.tokens.accessToken as string }
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

beforeAll(async () => {
  await prepareDatabase()
  app = await buildTestApp()
  const a = await register('a')
  const b = await register('b')
  ownerIds.push(a.userId, b.userId)
  tokenA = a.token
  tokenB = b.token
})

afterEach(() => {
  vi.unstubAllGlobals()
})

afterAll(async () => {
  if (ownerIds.length > 0) {
    await db.delete(skills).where(inArray(skills.ownerId, ownerIds))
    await db.delete(mcpServers).where(inArray(mcpServers.ownerId, ownerIds))
    await db.delete(users).where(inArray(users.id, ownerIds))
    for (const ownerId of ownerIds) {
      const home = await ensureUserDshHome(ownerId).catch(() => undefined)
      if (home !== undefined) await rm(home, { recursive: true, force: true })
    }
  }
  await app.close()
  await closeTestDatabase()
})

describe('资产能力与 Skill 导入', () => {
  it('返回当前运行端能力矩阵', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/openbot/assets/capabilities',
      headers: bearer(tokenA),
    })
    expect(response.statusCode).toBe(200)
    expect(response.json().capabilities).toMatchObject({
      surface: 'local',
      transports: ['stdio', 'streamable-http'],
      supportsSkillFiles: true,
    })
  })

  it('粘贴 SKILL.md 导入：状态 installed、写入 DSH skills 目录、支持探测/启停/卸载', async () => {
    const imported = await app.inject({
      method: 'POST',
      url: '/openbot/assets/skills/import',
      headers: bearer(tokenA),
      payload: {
        source: {
          kind: 'inline',
          content: SKILL_MD.replace('install-demo', `install-demo-${PREFIX}`),
        },
        enabled: true,
      },
    })
    expect(imported.statusCode).toBe(201)
    const skill = imported.json().skill as {
      id: string
      name: string
      status: string
      manifest: { content: string }
      version: string
      runtimeCapabilities: string[]
    }
    expect(skill.name).toBe(`install-demo-${PREFIX}`)
    expect(skill.status).toBe('installed')
    expect(skill.version).toBe('1.0.0')
    expect(skill.runtimeCapabilities).toContain('instructions')

    const home = await ensureUserDshHome(ownerIds[0]!)
    const file = join(home, 'skills', skill.name, 'SKILL.md')
    expect(await exists(file)).toBe(true)
    expect(await readFile(file, 'utf8')).toContain('安装验证')

    const duplicate = await app.inject({
      method: 'POST',
      url: '/openbot/assets/skills/import',
      headers: bearer(tokenB),
      payload: {
        source: {
          kind: 'inline',
          content: SKILL_MD.replace('install-demo', `install-demo-${PREFIX}`),
        },
      },
    })
    expect(duplicate.statusCode).toBe(201)

    const duplicateA = await app.inject({
      method: 'POST',
      url: '/openbot/assets/skills/import',
      headers: bearer(tokenA),
      payload: {
        source: {
          kind: 'inline',
          content: SKILL_MD.replace('install-demo', `install-demo-${PREFIX}`),
        },
      },
    })
    expect(duplicateA.statusCode).toBe(409)
    expect(duplicateA.json().error.code).toBe('SKILL_NAME_TAKEN')

    const probe = await app.inject({
      method: 'POST',
      url: `/openbot/assets/skills/${skill.id}/probe`,
      headers: bearer(tokenA),
    })
    expect(probe.statusCode).toBe(200)
    expect(probe.json().skill.status).toBe('installed')

    const foreign = await app.inject({
      method: 'POST',
      url: `/openbot/assets/skills/${skill.id}/probe`,
      headers: bearer(tokenB),
    })
    expect(foreign.statusCode).toBe(404)

    const disabled = await app.inject({
      method: 'PATCH',
      url: `/openbot/assets/skills/${skill.id}`,
      headers: bearer(tokenA),
      payload: { enabled: false },
    })
    expect(disabled.statusCode).toBe(200)
    expect(disabled.json().skill.status).toBe('disabled')
    expect(await exists(file)).toBe(false)

    const enabled = await app.inject({
      method: 'PATCH',
      url: `/openbot/assets/skills/${skill.id}`,
      headers: bearer(tokenA),
      payload: { enabled: true },
    })
    expect(enabled.statusCode).toBe(200)
    expect(enabled.json().skill.status).toBe('installed')
    expect(await exists(file)).toBe(true)

    const sync = await app.inject({
      method: 'POST',
      url: `/openbot/assets/skills/${skill.id}/sync`,
      headers: bearer(tokenA),
    })
    expect(sync.statusCode).toBe(200)
    expect(sync.json().skill.status).toBe('installed')

    const removed = await app.inject({
      method: 'DELETE',
      url: `/openbot/assets/skills/${skill.id}`,
      headers: bearer(tokenA),
    })
    expect(removed.statusCode).toBe(204)
    expect(await exists(file)).toBe(false)
  })

  it('拒绝非法 Skill manifest，并支持 URL 导入', async () => {
    const invalid = await app.inject({
      method: 'POST',
      url: '/openbot/assets/skills/import',
      headers: bearer(tokenA),
      payload: { source: { kind: 'inline', content: 'no frontmatter' } },
    })
    expect(invalid.statusCode).toBe(400)

    const traversal = await app.inject({
      method: 'POST',
      url: '/openbot/assets/skills/import',
      headers: bearer(tokenA),
      payload: {
        source: {
          kind: 'inline',
          manifest: {
            name: `bad-path-${PREFIX}`,
            description: 'x',
            content: `---\nname: bad-path-${PREFIX}\ndescription: x\n---\nbody`,
            files: [{ path: '../evil.txt', content: 'x' }],
          },
        },
      },
    })
    expect(traversal.statusCode).toBe(400)

    const fetchMock = vi.fn(
      async () =>
        new Response(SKILL_MD.replace('install-demo', `url-skill-${PREFIX}`), {
          status: 200,
          headers: { 'content-type': 'text/markdown' },
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const imported = await app.inject({
      method: 'POST',
      url: '/openbot/assets/skills/import',
      headers: bearer(tokenA),
      payload: { source: { kind: 'url', url: 'https://skills.example.test/url-skill.md' } },
    })
    expect(imported.statusCode).toBe(201)
    expect(imported.json().skill).toMatchObject({
      name: `url-skill-${PREFIX}`,
      status: 'installed',
      sourceUrl: 'https://skills.example.test/url-skill.md',
    })

    const blocked = await app.inject({
      method: 'POST',
      url: '/openbot/assets/skills/import',
      headers: bearer(tokenA),
      payload: { source: { kind: 'url', url: 'http://127.0.0.1/skill.md' } },
    })
    expect(blocked.statusCode).toBe(400)
    expect(blocked.json().error.code).toBe('ASSET_URL_FORBIDDEN')
  })
})

describe('MCP 导入、探测与 patch 同步', () => {
  it('导入 stdio MCP：探测 connected、生成 patch、密钥加密脱敏、启停与卸载', async () => {
    const serverName = `fixture_${PREFIX.replace(/[^a-zA-Z0-9]/g, '_').slice(-12)}`
    const imported = await app.inject({
      method: 'POST',
      url: '/openbot/assets/mcp-servers/import',
      headers: bearer(tokenA),
      payload: {
        source: {
          kind: 'inline',
          manifest: {
            serverName,
            name: `Fixture MCP ${PREFIX}`,
            description: 'stdio fixture',
            version: '1.2.3',
            transport: 'stdio',
            command: process.execPath,
            args: ['-e', MCP_FIXTURE_SCRIPT],
            env: { API_TOKEN: 'secret-123', MODE: 'test' },
          },
        },
        enabled: true,
      },
    })
    expect(imported.statusCode).toBe(201)
    const bodyText = imported.body
    expect(bodyText).not.toContain('secret-123')
    const server = imported.json().mcpServer as {
      id: string
      name: string
      serverName: string
      status: string
      toolCount: number
      hasSecrets: boolean
      secretKeys: string[]
      config: Record<string, unknown>
    }
    expect(server.serverName).toBe(serverName)
    expect(server.status).toBe('connected')
    expect(server.toolCount).toBe(1)
    expect(server.hasSecrets).toBe(true)
    expect(server.secretKeys).toContain('env.API_TOKEN')

    const home = await ensureUserDshHome(ownerIds[0]!)
    const patchFile = join(home, 'assets.mcp.patch.yml')
    expect(await exists(patchFile)).toBe(true)
    const patch = await readFile(patchFile, 'utf8')
    expect(patch).toContain('@deepseek-ai/dsh-mcp-client')
    expect(patch).toContain(`colax-mcp-${serverName}`)
    expect(patch).toContain('"MODE": "test"')
    expect(patch).not.toContain('secret-123')

    const probe = await app.inject({
      method: 'POST',
      url: `/openbot/assets/mcp-servers/${server.id}/probe`,
      headers: bearer(tokenA),
    })
    expect(probe.statusCode).toBe(200)
    expect(probe.json().mcpServer).toMatchObject({ status: 'connected', toolCount: 1 })

    const sync = await app.inject({
      method: 'POST',
      url: `/openbot/assets/mcp-servers/${server.id}/sync`,
      headers: bearer(tokenA),
    })
    expect(sync.statusCode).toBe(200)

    const foreign = await app.inject({
      method: 'POST',
      url: `/openbot/assets/mcp-servers/${server.id}/probe`,
      headers: bearer(tokenB),
    })
    expect(foreign.statusCode).toBe(404)

    const disabled = await app.inject({
      method: 'PATCH',
      url: `/openbot/assets/mcp-servers/${server.id}`,
      headers: bearer(tokenA),
      payload: { enabled: false },
    })
    expect(disabled.statusCode).toBe(200)
    expect(disabled.json().mcpServer.status).toBe('disabled')
    expect(await exists(patchFile)).toBe(false)

    const enabled = await app.inject({
      method: 'PATCH',
      url: `/openbot/assets/mcp-servers/${server.id}`,
      headers: bearer(tokenA),
      payload: { enabled: true },
    })
    expect(enabled.statusCode).toBe(200)
    expect(enabled.json().mcpServer.status).toBe('connected')
    expect(await exists(patchFile)).toBe(true)

    const removed = await app.inject({
      method: 'DELETE',
      url: `/openbot/assets/mcp-servers/${server.id}`,
      headers: bearer(tokenA),
    })
    expect(removed.statusCode).toBe(204)
    expect(await exists(patchFile)).toBe(false)
  })

  it('导入 streamable-http MCP：探测 connected，headers 密钥脱敏写入 patch', async () => {
    let authHeader = ''
    const server: Server = createServer((request, response) => {
      let raw = ''
      request.on('data', (chunk) => {
        raw += chunk
      })
      request.on('end', () => {
        authHeader = String(request.headers.authorization ?? '')
        const message = JSON.parse(raw) as { id?: number; method?: string }
        if (message.id === undefined) {
          response.writeHead(202).end()
          return
        }
        const result =
          message.method === 'initialize'
            ? {
                protocolVersion: '2025-06-18',
                capabilities: { tools: {} },
                serverInfo: { name: 'http-fixture', version: '1.0.0' },
              }
            : { tools: [{ name: 'web_search', description: 'Search' }, { name: 'fetch' }] }
        response.writeHead(200, { 'content-type': 'application/json' })
        response.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result }))
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
    const address = server.address()
    const port = typeof address === 'object' && address !== null ? address.port : 0
    const serverName = `http_${PREFIX.replace(/[^a-zA-Z0-9]/g, '_').slice(-12)}`
    try {
      const imported = await app.inject({
        method: 'POST',
        url: '/openbot/assets/mcp-servers/import',
        headers: bearer(tokenA),
        payload: {
          source: {
            kind: 'inline',
            manifest: {
              serverName,
              transport: 'streamable-http',
              url: `http://127.0.0.1:${port}/mcp`,
              headers: { Authorization: 'Bearer secret-header-token' },
            },
          },
          enabled: true,
        },
      })
      expect(imported.statusCode).toBe(201)
      expect(imported.body).not.toContain('secret-header-token')
      const mcp = imported.json().mcpServer as {
        id: string
        status: string
        toolCount: number
        secretKeys: string[]
      }
      expect(mcp.status).toBe('connected')
      expect(mcp.toolCount).toBe(2)
      expect(mcp.secretKeys).toContain('header.Authorization')
      expect(authHeader).toBe('Bearer secret-header-token')

      const home = await ensureUserDshHome(ownerIds[0]!)
      const patch = await readFile(join(home, 'assets.mcp.patch.yml'), 'utf8')
      expect(patch).toContain('transport: streamable-http')
      expect(patch).toContain('headers:')
      expect(patch).toContain('"Authorization": !!js process.env.')
      expect(patch).not.toContain('secret-header-token')

      const removed = await app.inject({
        method: 'DELETE',
        url: `/openbot/assets/mcp-servers/${mcp.id}`,
        headers: bearer(tokenA),
      })
      expect(removed.statusCode).toBe(204)
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })

  it('远程 MCP 探测遇到 401 标记 needs_auth，错误信息不回显密钥', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('unauthorized', { status: 401 })),
    )
    const serverName = `auth_${PREFIX.replace(/[^a-zA-Z0-9]/g, '_').slice(-12)}`
    const imported = await app.inject({
      method: 'POST',
      url: '/openbot/assets/mcp-servers/import',
      headers: bearer(tokenA),
      payload: {
        source: {
          kind: 'inline',
          manifest: {
            serverName,
            transport: 'streamable-http',
            url: 'https://auth.example.test/mcp',
            headers: { Authorization: 'Bearer top-secret-token' },
          },
        },
      },
    })
    expect(imported.statusCode).toBe(201)
    expect(imported.body).not.toContain('top-secret-token')
    const server = imported.json().mcpServer as { id: string; status: string }
    expect(server.status).toBe('needs_auth')

    const retry = await app.inject({
      method: 'POST',
      url: `/openbot/assets/mcp-servers/${server.id}/retry`,
      headers: bearer(tokenA),
    })
    expect(retry.statusCode).toBe(200)
    expect(retry.json().mcpServer.status).toBe('needs_auth')

    await app.inject({
      method: 'DELETE',
      url: `/openbot/assets/mcp-servers/${server.id}`,
      headers: bearer(tokenA),
    })
  })

  it('探测失败记录 failed，同步错误与非法 manifest 返回稳定错误码', async () => {
    const serverName = `fail_${PREFIX.replace(/[^a-zA-Z0-9]/g, '_').slice(-12)}`
    const imported = await app.inject({
      method: 'POST',
      url: '/openbot/assets/mcp-servers/import',
      headers: bearer(tokenA),
      payload: {
        source: {
          kind: 'inline',
          manifest: {
            serverName,
            transport: 'stdio',
            command: process.execPath,
            args: ['-e', 'process.exit(2)'],
          },
        },
        enabled: true,
      },
    })
    expect(imported.statusCode).toBe(201)
    const server = imported.json().mcpServer as { id: string; status: string }
    expect(['failed', 'needs_auth']).toContain(server.status)
    expect(server.status).toBe('failed')

    const retry = await app.inject({
      method: 'POST',
      url: `/openbot/assets/mcp-servers/${server.id}/retry`,
      headers: bearer(tokenA),
    })
    expect(retry.statusCode).toBe(200)
    expect(retry.json().mcpServer.status).toBe('failed')

    const invalid = await app.inject({
      method: 'POST',
      url: '/openbot/assets/mcp-servers/import',
      headers: bearer(tokenA),
      payload: {
        source: {
          kind: 'inline',
          manifest: { serverName: 'bad name', transport: 'stdio', command: 'x' },
        },
      },
    })
    expect(invalid.statusCode).toBe(400)

    await app.inject({
      method: 'DELETE',
      url: `/openbot/assets/mcp-servers/${server.id}`,
      headers: bearer(tokenA),
    })
    expect(await exists(join(await ensureUserDshHome(ownerIds[0]!), 'assets.mcp.patch.yml'))).toBe(
      false,
    )
  })
})
