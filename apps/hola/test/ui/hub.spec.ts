/**
 * @name hub.spec.ts
 * @description 自动化测试：Hola 扩展管理「Hub」页签的目录、安装、版本更新、发布与错误态。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { expect, test, type Page } from '@playwright/test'

const TOKENS = {
  accessToken: 'mock-access-token',
  refreshToken: 'mock-refresh-token',
  tokenType: 'Bearer',
  expiresIn: 900,
}

function json(body: unknown, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify(body) }
}

/** 认证与基础工作台接口走 route mock，Hub 用例不依赖真实后端与邮件投递。 */
async function mockWorkspace(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.localStorage.clear()
  })
  await page.context().clearCookies()
  await page.route('**/auth/oauth/providers', (route) => route.fulfill(json({ providers: [] })))
  await page.route('**/auth/login', (route) =>
    route.fulfill(json({ user: { id: 'u-1', email: 'qa@example.com' }, tokens: TOKENS })),
  )
  await page.route('**/auth/refresh', (route) => route.fulfill(json({ tokens: TOKENS })))
  await page.route('**/me', (route) =>
    route.fulfill(
      json({
        user: {
          id: 'u-1',
          email: 'qa@example.com',
          displayName: 'QA 用户',
          status: 'active',
          createdAt: '2026-01-01T00:00:00Z',
          emailVerifiedAt: '2026-01-01T00:00:00Z',
        },
        roles: [],
        permissions: [],
        profile: { displayName: 'QA 用户' },
        oauth: [],
      }),
    ),
  )
  await page.route('**/sessions', (route) => route.fulfill(json({ sessions: [] })))
  await page.route('**/openbot/projects', (route) => route.fulfill(json({ projects: [] })))
  await page.route('**/openbot/agents', (route) => route.fulfill(json({ agents: [] })))
  await page.route('**/openbot/providers', (route) => route.fulfill(json({ providers: [] })))
  await page.route('**/openbot/webcli/status', (route) =>
    route.fulfill(json({ webcli: { enabled: false } })),
  )
  await page.route('**/openbot/assets/capabilities', (route) =>
    route.fulfill(
      json({
        capabilities: {
          surface: 'local',
          transports: ['stdio', 'streamable-http'],
          importModes: ['inline', 'url'],
          supportsSkillFiles: true,
          supportsSkillScripts: true,
          supportsOAuth: true,
          maxSkillBytes: 65536,
          maxSkillFiles: 16,
          maxImportBytes: 524288,
        },
      }),
    ),
  )
  await page.route('**/openbot/assets/skills', (route) => route.fulfill(json({ skills: [] })))
  await page.route('**/openbot/assets/mcp-servers', (route) =>
    route.fulfill(json({ mcpServers: [] })),
  )
  await page.route('**/openbot/assets/agents', (route) => route.fulfill(json({ agents: [] })))
  await page.route('**/healthz', (route) => route.fulfill(json({ ok: true })))
}

async function enterHubTab(page: Page): Promise<void> {
  await page.goto('/')
  await page.locator('#email').fill('qa@example.com')
  await page.locator('#password').fill('password-123')
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page.getByLabel('消息输入框')).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: '扩展管理' }).click()
  await expect(page.getByRole('heading', { name: '扩展管理' })).toBeVisible()
  await page.getByTestId('hub-tab').click()
}

function asset(overrides: Record<string, unknown> = {}) {
  return {
    id: 'hub-asset-1',
    kind: 'skill',
    name: 'code-review',
    displayName: 'Code Review',
    description: '官方认证代码评审技能',
    category: 'development',
    tags: ['review'],
    version: '1.0.0',
    manifest: { name: 'code-review' },
    sourceUrl: null,
    checksum: 'abc',
    capabilities: [],
    surface: 'both',
    verificationLevel: 'official',
    status: 'published',
    installCount: 3,
    authorId: 'u-author',
    publishedAt: '2026-12-31T00:00:00.000Z',
    updatedAt: '2026-12-31T00:00:00.000Z',
    ...overrides,
  }
}

test('Hub 页签展示官方目录，支持安装与版本更新', async ({ page }) => {
  await mockWorkspace(page)
  const installed = {
    id: 'inst-1',
    assetId: 'hub-asset-1',
    assetName: 'code-review',
    displayName: 'Code Review',
    kind: 'skill',
    targetKind: 'skill',
    targetId: 'personal-1',
    installedVersion: '1.0.0',
    latestVersion: '1.1.0',
    updateAvailable: true,
    syncedAt: null,
  }
  let installCalls = 0
  let updateCalls = 0

  await page.route('**/hub/assets?*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [asset()], total: 1, page: 1, pageSize: 20 }),
    }),
  )
  await page.route('**/hub/installations', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: installCalls > 0 ? [installed] : [],
      }),
    }),
  )
  await page.route('**/hub/assets/hub-asset-1/install', (route) => {
    installCalls += 1
    return route.fulfill(json({ installation: installed, created: true }))
  })
  await page.route('**/hub/installations/inst-1', (route) => {
    updateCalls += 1
    return route.fulfill(
      json({ installation: { ...installed, installedVersion: '1.1.0' }, updated: true }),
    )
  })

  await enterHubTab(page)
  await expect(page.getByTestId('hub-asset-hub-asset-1')).toContainText('官方认证')
  await page.getByTestId('hub-install-hub-asset-1').click()
  await expect.poll(() => installCalls).toBe(1)
  await expect.poll(() => page.getByTestId('hub-installation-inst-1').count()).toBe(1)
  await page.getByTestId('hub-installation-inst-1').getByRole('button', { name: '更新' }).click()
  await expect.poll(() => updateCalls).toBe(1)
})

test('Hub 目录接口失败时展示错误并支持重试', async ({ page }) => {
  await mockWorkspace(page)
  let attempts = 0
  await page.route('**/hub/assets?*', (route) => {
    attempts += 1
    if (attempts === 1) {
      return route.fulfill(
        json({ error: { code: 'API_UNAVAILABLE', message: 'Hub 服务暂时不可用' } }, 503),
      )
    }
    return route.fulfill(json({ items: [asset()], total: 1, page: 1, pageSize: 20 }))
  })
  await page.route('**/hub/installations', (route) => route.fulfill(json({ items: [] })))

  await enterHubTab(page)
  await expect(page.getByText('服务暂时不可用，请稍后重试')).toBeVisible()
  await page.getByTestId('hub-refresh').click()
  await expect(page.getByTestId('hub-asset-hub-asset-1')).toBeVisible()
})

test('Hub 发布表单校验名称并提交审核', async ({ page }) => {
  await mockWorkspace(page)
  const submitted: string[] = []
  await page.route('**/hub/assets?*', (route) =>
    route.fulfill(json({ items: [], total: 0, page: 1, pageSize: 20 })),
  )
  await page.route('**/hub/installations', (route) => route.fulfill(json({ items: [] })))
  await page.route('**/hub/assets', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    const body = route.request().postDataJSON() as { name: string }
    submitted.push(body.name)
    return route.fulfill(json({ asset: asset({ id: 'hub-new', name: body.name }) }, 201))
  })
  await page.route('**/hub/assets/hub-new/submit', (route) =>
    route.fulfill(json({ asset: asset({ id: 'hub-new', status: 'pending_review' }) })),
  )

  await enterHubTab(page)
  const submit = page.getByRole('button', { name: '提交审核' })
  await expect(submit).toBeDisabled()
  await page.getByLabel('发布资产名称').fill('qa-hub-skill')
  await submit.click()
  await expect.poll(() => submitted).toEqual(['qa-hub-skill'])
})
