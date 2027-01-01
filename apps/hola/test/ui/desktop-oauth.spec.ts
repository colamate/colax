/**
 * @name desktop-oauth.spec.ts
 * @description 桌面端（统一版与 Online 版共享前端）OAuth 登录自动化：模拟 Tauri WebView 与回调改道。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { expect, test, type Page } from '@playwright/test'

const TOKENS = {
  accessToken: 'mock-desktop-access-token',
  refreshToken: 'mock-desktop-refresh-token',
  tokenType: 'Bearer',
  expiresIn: 900,
}

function json(body: unknown, status = 200) {
  return {
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  }
}

/** 模拟桌面端已初始化云端模式，并注入 Tauri 桥标记桌面平台。 */
async function mockDesktop(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.localStorage.clear()
    window.localStorage.setItem(
      'colax.hola.runtime.v1',
      JSON.stringify({
        initialized: true,
        mode: 'cloud',
        cloudApiBase: 'https://api.colamuse.com',
        localApiBase: 'http://127.0.0.1:3000',
      }),
    )
    Object.defineProperty(window, '__TAURI_INTERNALS__', {
      value: { invoke: async () => undefined },
      configurable: true,
    })
  })
  await page.context().clearCookies()
  await page.route('**/auth/oauth/providers', (route) =>
    route.fulfill(
      json({
        providers: [
          { provider: 'google', configured: true, connected: false },
          { provider: 'github', configured: true, connected: false },
        ],
      }),
    ),
  )
  await page.route('**/auth/oauth/ticket', (route) =>
    route.fulfill(
      json({ user: { id: 'u-desktop', email: 'desktop@example.com' }, tokens: TOKENS }),
    ),
  )
  await page.route('**/auth/refresh', (route) => route.fulfill(json({ tokens: TOKENS })))
  await page.route('**/auth/logout', (route) => route.fulfill({ status: 204, body: '' }))
  await page.route('**/me', (route) =>
    route.fulfill(
      json({
        user: {
          id: 'u-desktop',
          email: 'desktop@example.com',
          displayName: 'Desktop QA',
          status: 'active',
          createdAt: '2026-01-01T00:00:00Z',
          emailVerifiedAt: '2026-01-01T00:00:00Z',
        },
        roles: [],
        permissions: [],
        profile: {
          displayName: 'Desktop QA',
          githubUrl: null,
          country: null,
          workExperience: [],
          education: [],
          bio: null,
        },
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
  await page.route('**/healthz', (route) => route.fulfill(json({ ok: true })))
}

test.describe('桌面端 OAuth 登录闭环', () => {
  test('点击 Google 登录后由应用根路径消费票据并进入 Hola，不落到个人中心', async ({ page }) => {
    await mockDesktop(page)
    const requested: string[] = []
    await page.goto('/')
    await page.route('**/auth/oauth/google/start*', (route) => {
      requested.push(route.request().url())
      // 模拟 Rust 导航拦截：公网回调被改写到应用自身 origin 的根路径。
      return route.fulfill({
        status: 302,
        headers: {
          location: new URL(
            '/#ticket=desktop-google-ticket&provider=google&mode=login&redirect=%2F',
            page.url(),
          ).toString(),
        },
      })
    })

    await expect(page.getByRole('heading', { name: '登录 Hola' })).toBeVisible()
    await page.getByTestId('oauth-google').click()
    await expect(page.getByLabel('消息输入框')).toBeVisible({ timeout: 15_000 })

    expect(requested[0]).toBe(
      'https://api.colamuse.com/auth/oauth/google/start?mode=login&redirect=%2F&app=hola',
    )
    const url = new URL(page.url())
    expect(url.pathname).toBe('/')
    expect(url.hash).toBe('')
    expect(url.searchParams.get('ticket')).toBeNull()
    expect(page.url()).not.toContain('ucenter')
  })

  test('直接落到桌面端 /auth/callback 回调页也能兑换票据并进入 Hola 首页', async ({ page }) => {
    await mockDesktop(page)
    await page.goto(
      '/auth/callback#ticket=desktop-direct-ticket&provider=google&mode=login&redirect=%2F',
    )
    await expect(page.getByLabel('消息输入框')).toBeVisible({ timeout: 15_000 })

    const url = new URL(page.url())
    expect(url.pathname).toBe('/')
    expect(url.hash).toBe('')
    expect(url.searchParams.get('ticket')).toBeNull()
  })

  test('桌面端回调票据失败时停留在 Hola 登录页并可重试', async ({ page }) => {
    await mockDesktop(page)
    let attempts = 0
    await page.goto('/')
    await page.route('**/auth/oauth/google/start*', (route) =>
      route.fulfill({
        status: 302,
        headers: {
          location: new URL(
            '/#ticket=desktop-fail-ticket&provider=google&mode=login&redirect=%2F',
            page.url(),
          ).toString(),
        },
      }),
    )
    await page.route('**/auth/oauth/ticket', (route) => {
      attempts += 1
      if (attempts === 1) {
        return route.fulfill(
          json({ error: { code: 'OAUTH_STATE_INVALID', message: 'Invalid OAuth state' } }, 400),
        )
      }
      return route.fulfill(
        json({ user: { id: 'u-desktop', email: 'desktop@example.com' }, tokens: TOKENS }),
      )
    })

    await page.getByTestId('oauth-google').click()
    await expect(page.getByRole('heading', { name: '登录 Hola' })).toBeVisible()
    await expect(page.getByRole('button', { name: '重试第三方登录' })).toBeVisible()
    await page.getByRole('button', { name: '重试第三方登录' }).click()
    await expect(page.getByLabel('消息输入框')).toBeVisible({ timeout: 15_000 })
  })
})
