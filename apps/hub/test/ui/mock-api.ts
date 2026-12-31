/**
 * @name mock-api.ts
 * @description Hub Playwright 用例的 `/colax-api/**` 确定性接口 mock 与内存状态。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { Page, Route } from '@playwright/test'

export const API_PATTERN = '**/colax-api/**'
export const USER_TOKEN = 'user-demo-token'
export const MANAGER_TOKEN = 'manager-demo-token'

export interface MockAsset {
  id: string
  kind: string
  name: string
  displayName: string
  description: string
  category: string
  tags: string[]
  version: string
  manifest: Record<string, unknown>
  sourceUrl: string | null
  checksum: string
  capabilities: string[]
  surface: string
  status: string
  reviewNote: string | null
  installCount: number
  publishedAt: string | null
  authorId: string
  createdAt: string
  updatedAt: string
  versions: Array<{
    id: string
    version: string
    checksum: string
    changelog: string | null
    publishedAt: string | null
    createdAt: string
  }>
}

export interface MockRequirement {
  id: string
  platform: string
  module: string
  title: string
  description: string
  status: string
  priority: string
  prdRef: string | null
  submitterId: string
  assigneeId: string | null
  voteCount: number
  closedAt: string | null
  createdAt: string
  updatedAt: string
  comments: Array<{
    id: string
    requirementId: string
    authorId: string
    authorRole: string
    body: string
    createdAt: string
  }>
}

export interface MockState {
  assets: MockAsset[]
  installations: Array<{
    id: string
    assetId: string
    assetName: string
    displayName: string
    kind: string
    targetKind: string
    targetId: string
    installedVersion: string
    latestVersion: string
    updateAvailable: boolean
    syncedAt: string | null
    createdAt: string
    updatedAt: string
  }>
  requirements: MockRequirement[]
  catalogError?: string
  catalogDelayMs?: number
  requirementsError?: string
}

function now(): string {
  return '2026-12-30T10:00:00.000Z'
}

export function asset(overrides: Partial<MockAsset> = {}): MockAsset {
  return {
    id: 'asset-skill-1',
    kind: 'skill',
    name: 'code-review-skill',
    displayName: '代码审查技能',
    description: '帮助审查代码变更并给出改进建议',
    category: 'development',
    tags: ['开发', '审查'],
    version: '1.0.0',
    manifest: { content: '---\nname: code-review-skill\n---\n', token: '${HUB_SECRET:KEY}' },
    sourceUrl: null,
    checksum: 'abc1234567890',
    capabilities: ['read'],
    surface: 'both',
    status: 'published',
    reviewNote: null,
    installCount: 12,
    publishedAt: now(),
    authorId: 'usr_demo',
    createdAt: now(),
    updatedAt: now(),
    versions: [
      {
        id: 'ver-1',
        version: '1.0.0',
        checksum: 'abc1234567890',
        changelog: '首个版本',
        publishedAt: now(),
        createdAt: now(),
      },
    ],
    ...overrides,
  }
}

export function requirement(overrides: Partial<MockRequirement> = {}): MockRequirement {
  return {
    id: 'req-1',
    platform: 'hola',
    module: 'hola',
    title: '支持会话批量导出',
    description: '希望一次导出多个会话为 Markdown',
    status: 'open',
    priority: 'p1',
    prdRef: null,
    submitterId: 'usr_demo',
    assigneeId: null,
    voteCount: 3,
    closedAt: null,
    createdAt: now(),
    updatedAt: now(),
    comments: [],
    ...overrides,
  }
}

export function defaultState(): MockState {
  return {
    assets: [
      asset(),
      asset({
        id: 'asset-mcp-2',
        kind: 'mcp',
        name: 'cloud-mcp',
        displayName: '云端检索 MCP',
        description: '基于 streamable-http 的资料检索',
        category: 'integration',
        tags: ['检索'],
        surface: 'cloud',
        manifest: { transport: 'streamable-http', url: 'https://mcp.example.com/mcp' },
        installCount: 42,
      }),
      asset({
        id: 'asset-draft-3',
        kind: 'agent',
        name: 'pending-agent',
        displayName: '待审研究代理',
        description: '等待管理员审核的 Agent',
        status: 'pending_review',
        installCount: 0,
      }),
    ],
    installations: [],
    requirements: [
      requirement(),
      requirement({
        id: 'req-2',
        platform: 'hub',
        module: 'hub',
        title: '增加资源评分筛选',
        description: '按评分排序资源',
        status: 'planned',
        priority: 'p2',
        voteCount: 7,
        prdRef: 'docs/prd/v0.73.0_Hub管理平台.md',
      }),
    ],
  }
}

async function fulfill(route: Route, status: number, body?: unknown): Promise<void> {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: body === undefined ? '' : JSON.stringify(body),
  })
}

const fail = (route: Route, status: number, code: string, message: string) =>
  fulfill(route, status, { error: { code, message } })

function isUser(route: Route): boolean {
  return route.request().headers().authorization === `Bearer ${USER_TOKEN}`
}

function isManager(route: Route): boolean {
  return route.request().headers().authorization === `Bearer ${MANAGER_TOKEN}`
}

/** 安装统一接口 mock；不依赖真实后端，可按 state 注入空态/加载/错误场景。 */
export async function installHubApiMock(
  page: Page,
  state: MockState = defaultState(),
): Promise<void> {
  await page.route(API_PATTERN, async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace(/^\/colax-api/, '')
    const method = route.request().method()
    let body: Record<string, unknown> = {}
    try {
      body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>
    } catch {
      // GET/DELETE 无请求体。
    }

    if (path === '/me' && method === 'GET') {
      return isUser(route)
        ? fulfill(route, 200, { user: { id: 'usr_demo', email: 'demo@example.com' } })
        : fail(route, 401, 'UNAUTHORIZED', '请先登录')
    }

    if (path === '/manager/auth/login' && method === 'POST') {
      if (body.email === 'admin@example.com' && body.password === 'admin123') {
        return fulfill(route, 200, {
          manager: { id: 'mgr_1', email: 'admin@example.com' },
          tokens: { accessToken: MANAGER_TOKEN },
        })
      }
      return fail(route, 401, 'INVALID_CREDENTIALS', '邮箱或密码错误')
    }

    if (path === '/hub/assets' && method === 'GET') {
      if (state.catalogDelayMs !== undefined) {
        await new Promise((resolve) => setTimeout(resolve, state.catalogDelayMs))
      }
      if (state.catalogError !== undefined) {
        return fail(route, 500, 'INTERNAL_ERROR', state.catalogError)
      }
      const mine = url.searchParams.get('mine') === '1'
      if (mine && !isUser(route)) return fail(route, 401, 'UNAUTHORIZED', '请先登录')
      let items = state.assets.filter((item) =>
        mine ? item.authorId === 'usr_demo' : item.status === 'published',
      )
      const kind = url.searchParams.get('kind')
      const category = url.searchParams.get('category')
      const surface = url.searchParams.get('surface')
      const tag = url.searchParams.get('tag')
      const q = url.searchParams.get('q')
      if (kind) items = items.filter((item) => item.kind === kind)
      if (category) items = items.filter((item) => item.category === category)
      if (surface) items = items.filter((item) => item.surface === surface)
      if (tag) items = items.filter((item) => item.tags.includes(tag))
      if (q) {
        items = items.filter(
          (item) =>
            item.name.includes(q) || item.displayName.includes(q) || item.description.includes(q),
        )
      }
      const sort = url.searchParams.get('sort')
      if (sort === 'installs') items = items.toSorted((a, b) => b.installCount - a.installCount)
      if (sort === 'name')
        items = items.toSorted((a, b) => a.displayName.localeCompare(b.displayName))
      return fulfill(route, 200, { items, total: items.length, page: 1, pageSize: 20 })
    }

    if (path === '/hub/assets' && method === 'POST') {
      if (!isUser(route)) return fail(route, 401, 'HUB_UNAUTHORIZED', '请先登录')
      const name = String(body.name ?? '')
      if (!/^[a-z0-9][a-z0-9._-]{1,63}$/.test(name)) {
        return fail(route, 400, 'HUB_ASSET_NAME_INVALID', '名称格式不合法')
      }
      if (state.assets.some((item) => item.kind === body.kind && item.name === name)) {
        return fail(route, 409, 'HUB_ASSET_NAME_TAKEN', '同类型下已有同名资产')
      }
      const text = JSON.stringify(body.manifest ?? {})
      if (/sk-[A-Za-z0-9_-]{16,}/.test(text)) {
        return fail(route, 400, 'HUB_SECRET_PLAINTEXT', 'manifest 含明文密钥')
      }
      const created = asset({
        id: `asset-${state.assets.length + 1}`,
        kind: String(body.kind),
        name,
        displayName: String(body.displayName),
        description: String(body.description ?? ''),
        category: String(body.category ?? 'general'),
        tags: Array.isArray(body.tags) ? (body.tags as string[]) : [],
        version: String(body.version ?? '1.0.0'),
        surface: String(body.surface ?? 'both'),
        manifest: (body.manifest ?? {}) as Record<string, unknown>,
        status: 'draft',
        installCount: 0,
        versions: [],
      })
      state.assets.push(created)
      return fulfill(route, 201, { asset: created })
    }

    const assetMatch = /^\/hub\/assets\/([^/]+)(\/.*)?$/.exec(path)
    if (assetMatch?.[1] !== undefined) {
      const target = state.assets.find((item) => item.id === assetMatch[1])
      const suffix = assetMatch[2] ?? ''
      if (target === undefined) return fail(route, 404, 'HUB_ASSET_NOT_FOUND', '资产不存在')
      const isAuthor = isUser(route) && target.authorId === 'usr_demo'
      if (suffix === '' && method === 'GET') {
        if (target.status !== 'published' && !isAuthor && !isManager(route)) {
          return fail(route, 404, 'HUB_ASSET_NOT_FOUND', '资产不存在或无权查看')
        }
        return fulfill(route, 200, target)
      }
      if (suffix === '' && method === 'PATCH') {
        if (!isAuthor) return fail(route, 404, 'HUB_ASSET_NOT_FOUND', '无权编辑')
        Object.assign(target, body)
        return fulfill(route, 200, { asset: target })
      }
      if (suffix === '' && method === 'DELETE') {
        if (!isAuthor) return fail(route, 404, 'HUB_ASSET_NOT_FOUND', '无权删除')
        state.assets = state.assets.filter((item) => item.id !== target.id)
        return fulfill(route, 204)
      }
      if (suffix === '/submit' && method === 'POST') {
        if (!isAuthor) return fail(route, 404, 'HUB_ASSET_NOT_FOUND', '无权提交')
        target.status = 'pending_review'
        return fulfill(route, 200, { asset: target })
      }
      if (suffix === '/versions' && method === 'POST') {
        if (!isAuthor) return fail(route, 404, 'HUB_ASSET_NOT_FOUND', '无权发布版本')
        target.version = String(body.version)
        target.manifest = (body.manifest ?? target.manifest) as Record<string, unknown>
        target.status = 'pending_review'
        target.versions.unshift({
          id: `ver-${target.versions.length + 1}`,
          version: target.version,
          checksum: 'newchecksum',
          changelog: (body.changelog as string | null) ?? null,
          publishedAt: now(),
          createdAt: now(),
        })
        return fulfill(route, 201, { asset: target })
      }
      if (suffix === '/install' && method === 'POST') {
        if (!isUser(route)) return fail(route, 401, 'HUB_UNAUTHORIZED', '请先登录')
        if (target.status !== 'published') {
          return fail(route, 404, 'HUB_ASSET_NOT_PUBLISHED', '该资产尚未发布')
        }
        const existing = state.installations.find((item) => item.assetId === target.id)
        if (existing !== undefined) {
          return fulfill(route, 200, { installation: existing, created: false })
        }
        const installation = {
          id: `inst-${target.id}`,
          assetId: target.id,
          assetName: target.name,
          displayName: target.displayName,
          kind: target.kind,
          targetKind: target.kind,
          targetId: `hola-${target.id}`,
          installedVersion: target.version,
          latestVersion: target.version,
          updateAvailable: false,
          syncedAt: now(),
          createdAt: now(),
          updatedAt: now(),
        }
        state.installations.push(installation)
        target.installCount += 1
        return fulfill(route, 200, { installation, created: true })
      }
    }

    if (path === '/hub/installations' && method === 'GET') {
      return isUser(route)
        ? fulfill(route, 200, { items: state.installations })
        : fail(route, 401, 'HUB_UNAUTHORIZED', '请先登录')
    }

    const installationMatch = /^\/hub\/installations\/([^/]+)$/.exec(path)
    if (installationMatch?.[1] !== undefined) {
      if (!isUser(route)) return fail(route, 401, 'HUB_UNAUTHORIZED', '请先登录')
      const index = state.installations.findIndex((item) => item.id === installationMatch[1])
      if (index < 0) return fail(route, 404, 'HUB_INSTALL_ALREADY_EXISTS', '安装记录不存在')
      if (method === 'DELETE') {
        state.installations.splice(index, 1)
        return fulfill(route, 204)
      }
      if (method === 'POST') {
        const item = state.installations[index]
        if (item !== undefined) item.installedVersion = item.latestVersion
        return fulfill(route, 200, { installation: item, updated: true })
      }
    }

    if (path === '/hub/admin/reviews' && method === 'GET') {
      if (!isManager(route)) return fail(route, 403, 'HUB_UNAUTHORIZED_MANAGER', '需要管理员身份')
      const status = url.searchParams.get('status') ?? 'pending_review'
      return fulfill(route, 200, { items: state.assets.filter((item) => item.status === status) })
    }

    const reviewMatch = /^\/hub\/admin\/reviews\/([^/]+)$/.exec(path)
    if (reviewMatch?.[1] !== undefined && method === 'POST') {
      if (!isManager(route)) return fail(route, 403, 'HUB_UNAUTHORIZED_MANAGER', '需要管理员身份')
      const target = state.assets.find((item) => item.id === reviewMatch[1])
      if (target === undefined) return fail(route, 404, 'HUB_ASSET_NOT_FOUND', '资产不存在')
      const decision = String(body.decision)
      const comment = String(body.comment ?? '').trim()
      if (decision === 'reject' && comment === '') {
        return fail(route, 400, 'HUB_REVIEW_COMMENT_REQUIRED', '驳回必须填写审核意见')
      }
      target.status = decision === 'approve' ? 'published' : 'rejected'
      target.reviewNote = comment === '' ? null : comment
      return fulfill(route, 200, { asset: target })
    }

    const deprecateMatch = /^\/hub\/admin\/assets\/([^/]+)\/deprecate$/.exec(path)
    if (deprecateMatch?.[1] !== undefined && method === 'POST') {
      if (!isManager(route)) return fail(route, 403, 'HUB_UNAUTHORIZED_MANAGER', '需要管理员身份')
      const target = state.assets.find((item) => item.id === deprecateMatch[1])
      if (target === undefined) return fail(route, 404, 'HUB_ASSET_NOT_FOUND', '资产不存在')
      if (String(body.reason ?? '').trim() === '') {
        return fail(route, 400, 'HUB_REVIEW_COMMENT_REQUIRED', '下架必须填写原因')
      }
      target.status = 'deprecated'
      target.reviewNote = String(body.reason)
      return fulfill(route, 200, { asset: target })
    }

    if (path === '/hub/requirements' && method === 'GET') {
      if (state.requirementsError !== undefined) {
        return fail(route, 500, 'INTERNAL_ERROR', state.requirementsError)
      }
      let items = state.requirements
      for (const key of ['platform', 'status', 'priority', 'module'] as const) {
        const value = url.searchParams.get(key)
        if (value) items = items.filter((item) => item[key] === value)
      }
      const q = url.searchParams.get('q')
      if (q) items = items.filter((item) => item.title.includes(q) || item.description.includes(q))
      return fulfill(route, 200, { items, total: items.length, page: 1, pageSize: 20 })
    }

    if (path === '/hub/requirements' && method === 'POST') {
      if (!isUser(route)) return fail(route, 401, 'HUB_UNAUTHORIZED', '请先登录')
      const created = requirement({
        id: `req-${state.requirements.length + 1}`,
        platform: String(body.platform),
        module: String(body.module),
        title: String(body.title),
        description: String(body.description),
        priority: String(body.priority),
      })
      state.requirements.unshift(created)
      return fulfill(route, 201, { requirement: created })
    }

    const reqMatch = /^\/hub\/(?:admin\/)?requirements\/([^/]+)(\/.*)?$/.exec(path)
    if (reqMatch?.[1] !== undefined) {
      const target = state.requirements.find((item) => item.id === reqMatch[1])
      const suffix = reqMatch[2] ?? ''
      if (target === undefined) return fail(route, 404, 'HUB_REQUIREMENT_NOT_FOUND', '需求不存在')
      if (suffix === '' && method === 'GET') return fulfill(route, 200, target)
      if (suffix === '' && method === 'DELETE') {
        const managerCall = path.includes('/admin/')
        if (managerCall ? !isManager(route) : !isUser(route)) {
          return fail(route, 403, 'HUB_UNAUTHORIZED_MANAGER', '无权删除')
        }
        state.requirements = state.requirements.filter((item) => item.id !== target.id)
        return fulfill(route, 204)
      }
      if (suffix === '' && method === 'PATCH') {
        if (!isManager(route)) return fail(route, 403, 'HUB_UNAUTHORIZED_MANAGER', '需要管理员身份')
        if (body.status === 'declined' && String(body.reason ?? '').trim() === '') {
          return fail(route, 400, 'HUB_REVIEW_COMMENT_REQUIRED', '不采纳必须填写原因')
        }
        Object.assign(target, body)
        return fulfill(route, 200, { requirement: target })
      }
      if (suffix === '/vote' && method === 'POST') {
        if (!isUser(route)) return fail(route, 401, 'HUB_UNAUTHORIZED', '请先登录')
        target.voteCount += 1
        return fulfill(route, 200, { voted: true, voteCount: target.voteCount })
      }
      if (suffix === '/comments' && method === 'GET') {
        return fulfill(route, 200, { items: target.comments })
      }
      if (suffix === '/comments' && method === 'POST') {
        if (!isUser(route)) return fail(route, 401, 'HUB_UNAUTHORIZED', '请先登录')
        const comment = {
          id: `cm-${target.comments.length + 1}`,
          requirementId: target.id,
          authorId: 'usr_demo',
          authorRole: 'user',
          body: String(body.body ?? ''),
          createdAt: now(),
        }
        target.comments.unshift(comment)
        return fulfill(route, 201, { comment })
      }
    }

    return fail(route, 404, 'NOT_FOUND', '未匹配的 mock 接口')
  })
}

/** 在浏览器上下文注入有效用户 Cookie（Hub 仅信任 colax.auth.v1）。 */
export async function seedUserCookie(page: Page): Promise<void> {
  await page.context().addCookies([
    {
      name: 'colax.auth.v1',
      value: encodeURIComponent(
        JSON.stringify({
          email: 'demo@example.com',
          userId: 'usr_demo',
          accessToken: USER_TOKEN,
          refreshToken: 'refresh-demo',
        }),
      ),
      url: 'http://127.0.0.1:5178',
    },
  ])
}
