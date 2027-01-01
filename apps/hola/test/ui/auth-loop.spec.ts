/**
 * @name auth-loop.spec.ts
 * @description 自动化测试：v0.72.6 登录 target 落地、注册 Tab 置灰、退出回登录页、第三方登录与个人中心入口。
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

interface MockOptions {
  readonly ticketFailFirst?: boolean
  readonly emailVerifiedAt?: string | null
  readonly oauth?: readonly { provider: 'google' | 'github'; connected: boolean }[]
}

function json(body: unknown, status = 200) {
  return {
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  }
}

/** 全部认证与工作台接口走 page.route mock，用例不依赖真实后端与邮件投递。 */
async function mockAuthApi(page: Page, options: MockOptions = {}): Promise<void> {
  let ticketAttempts = 0
  const verifiedAt =
    options.emailVerifiedAt === undefined ? '2026-01-01T00:00:00Z' : options.emailVerifiedAt
  const oauth = options.oauth ?? [
    { provider: 'google', connected: true },
    { provider: 'github', connected: false },
  ]

  await page.addInitScript(() => {
    window.localStorage.clear()
  })
  await page.context().clearCookies()

  await page.route('**/auth/oauth/providers', (route) =>
    route.fulfill(
      json({
        providers: [
          { provider: 'google', configured: true, connected: false },
          { provider: 'github', configured: false, connected: false },
        ],
      }),
    ),
  )
  await page.route('**/auth/login', (route) =>
    route.fulfill(json({ user: { id: 'u-1', email: 'qa@example.com' }, tokens: TOKENS })),
  )
  await page.route('**/auth/oauth/ticket', (route) => {
    ticketAttempts += 1
    if (options.ticketFailFirst === true && ticketAttempts === 1) {
      return route.fulfill(
        json({ error: { code: 'OAUTH_STATE_INVALID', message: 'Invalid OAuth state' } }, 400),
      )
    }
    return route.fulfill(
      json({ user: { id: 'u-oauth', email: 'oauth@example.com' }, tokens: TOKENS }),
    )
  })
  await page.route('**/auth/refresh', (route) => route.fulfill(json({ tokens: TOKENS })))
  await page.route('**/auth/logout', (route) => route.fulfill({ status: 204, body: '' }))
  await page.route('**/me', (route) =>
    route.fulfill(
      json({
        user: {
          id: 'u-1',
          email: 'qa@example.com',
          displayName: 'QA 用户',
          status: 'active',
          createdAt: '2026-01-01T00:00:00Z',
          emailVerifiedAt: verifiedAt,
        },
        roles: [],
        permissions: [],
        profile: {
          displayName: 'QA 用户',
          githubUrl: null,
          country: null,
          workExperience: [],
          education: [],
          bio: null,
        },
        oauth: [
          {
            provider: 'google',
            connected: oauth.some((item) => item.provider === 'google' && item.connected),
            email: null,
            connectedAt: null,
          },
          {
            provider: 'github',
            connected: oauth.some((item) => item.provider === 'github' && item.connected),
            email: null,
            connectedAt: null,
          },
        ],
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

const enterWorkspace = async (page: Page): Promise<void> => {
  await expect(page.getByLabel('消息输入框')).toBeVisible({ timeout: 15_000 })
}

const submitLogin = async (page: Page): Promise<void> => {
  await page.locator('#email').fill('qa@example.com')
  await page.locator('#password').fill('password-123')
  await page.getByRole('button', { name: '登录', exact: true }).click()
}

test.describe('Hola 登录闭环', () => {
  test('注册 Tab 置灰不可切换，不展示验证码输入', async ({ page }) => {
    await mockAuthApi(page)
    await page.goto('/')
    const registerTab = page.getByRole('tab', { name: '注册' })
    await expect(registerTab).toBeDisabled()
    await expect(page.getByRole('tab', { name: '验证邮箱' })).toHaveCount(0)
    await registerTab.click({ force: true })
    await expect(page.getByRole('heading', { name: '登录 Hola' })).toBeVisible()
    await expect(page.getByLabel('邮箱验证码')).toHaveCount(0)
    await expect(page.getByTestId('oauth-google')).toBeEnabled()
  })

  test('移动端登录页第三方按钮在卡片内，Tab 等分无空白', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await context.newPage()
    await mockAuthApi(page)
    await page.goto('/')
    const card = await page.getByTestId('login-card').boundingBox()
    const github = await page.getByTestId('oauth-github').boundingBox()
    expect(card).not.toBeNull()
    expect(github).not.toBeNull()
    expect(github!.x + github!.width).toBeLessThanOrEqual(card!.x + card!.width)

    const tablist = await page.getByRole('tablist').boundingBox()
    const registerTab = await page.getByRole('tab', { name: '注册' }).boundingBox()
    expect(tablist!.x + tablist!.width - (registerTab!.x + registerTab!.width)).toBeLessThan(4)
    await context.close()
  })

  test('登录页 target 为 Hola 地址时登录成功后跳转到 target 地址', async ({ page }) => {
    await mockAuthApi(page)
    await page.goto('/')
    const origin = new URL(page.url()).origin
    await page.goto(`/?target=${encodeURIComponent(`${origin}/`)}`)
    await submitLogin(page)
    await enterWorkspace(page)
    expect(page.url()).toBe(`${origin}/`)
  })

  test('登录页 target 为非法外链时登录后留在本站且清理 target 参数', async ({ page }) => {
    await mockAuthApi(page)
    await page.goto('/')
    const origin = new URL(page.url()).origin
    await page.goto(`/?target=${encodeURIComponent('https://evil.example.com/steal')}`)
    await submitLogin(page)
    await enterWorkspace(page)
    expect(new URL(page.url()).origin).toBe(origin)
    expect(new URL(page.url()).searchParams.get('target')).toBeNull()
  })

  test('退出登录后登录页携带 target=Hola 个人页面地址，重新登录后回到该地址', async ({ page }) => {
    await mockAuthApi(page)
    await page.goto('/')
    const origin = new URL(page.url()).origin
    await submitLogin(page)
    await enterWorkspace(page)

    await page.getByRole('button', { name: 'qa@example.com' }).click()
    await page.getByRole('menuitem', { name: '退出登录' }).click()
    await expect(page.getByRole('heading', { name: '登录 Hola' })).toBeVisible({ timeout: 10_000 })
    const loginUrl = new URL(page.url())
    expect(loginUrl.searchParams.get('target')).toBe(`${origin}/`)

    await submitLogin(page)
    await enterWorkspace(page)
    expect(page.url()).toBe(`${origin}/`)
  })

  test('登录页第三方登录按钮按配置呈现；已配置供应商跳转授权入口', async ({ page }) => {
    await mockAuthApi(page)
    await page.route('**/auth/oauth/google/start*', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<html>oauth</html>' }),
    )
    await page.goto('/')

    await expect(page.getByTestId('oauth-google')).toBeEnabled()
    await expect(page.getByTestId('oauth-github')).toBeDisabled()
    await expect(page.getByText('GitHub 未配置')).toBeVisible()

    const start = page.waitForRequest((request) =>
      request.url().includes('/auth/oauth/google/start'),
    )
    await page.getByTestId('oauth-google').click()
    const apiBase = process.env.HOLA_API_URL ?? 'http://127.0.0.1:3000'
    expect((await start).url()).toBe(
      `${apiBase}/auth/oauth/google/start?mode=login&redirect=%2F&app=hola`,
    )
  })

  test('Online 版点击 Google 登录后经 Hola 回调页回到 Hola 工作台，不再进入个人中心', async ({
    page,
  }) => {
    await mockAuthApi(page)
    await page.goto('/')
    await page.route('**/auth/oauth/google/start*', (route) =>
      route.fulfill({
        status: 302,
        headers: {
          location: new URL(
            '/auth/callback#ticket=google-online-ticket&provider=google&mode=login&redirect=%2F',
            page.url(),
          ).toString(),
        },
      }),
    )
    await page.getByTestId('oauth-google').click()

    await enterWorkspace(page)
    const url = new URL(page.url())
    expect(url.pathname).toBe('/')
    expect(url.hash).toBe('')
    expect(url.searchParams.get('ticket')).toBeNull()
  })

  test('OAuth 回调票据写入登录态并清理 URL；失败时保留重试入口', async ({ page }) => {
    await mockAuthApi(page, { ticketFailFirst: true })
    await page.goto('/#ticket=one-time-ticket&provider=google&mode=login')

    await expect(page.getByRole('alert')).toContainText('第三方登录状态已失效')
    await expect(page).toHaveURL(/ticket=one-time-ticket/)

    await page.getByRole('button', { name: '重试第三方登录' }).click()
    await enterWorkspace(page)
    await expect(page).not.toHaveURL(/ticket=/)
  })

  test('个人设置菜单含个人中心入口，用户中心展示验证状态与绑定状态', async ({ page }) => {
    await mockAuthApi(page)
    await page.goto('/')
    await submitLogin(page)
    await enterWorkspace(page)

    await page.getByRole('button', { name: 'qa@example.com' }).click()
    await expect(page.getByTestId('account-personal-center')).toContainText('个人中心')
    await page.getByRole('menuitem', { name: '设置' }).click()
    await page.getByRole('button', { name: '用户中心' }).click()

    await expect(page.getByTestId('account-email-verified')).toHaveText('已验证')
    await expect(page.getByTestId('account-oauth-google')).toHaveText('已绑定')
    await expect(page.getByTestId('account-oauth-github')).toHaveText('未绑定')
    await expect(page.getByTestId('account-ucenter-link')).toHaveText('个人中心设置')
    await expect(page.getByTestId('account-ucenter-link')).toHaveAttribute(
      'href',
      'http://127.0.0.1:5177/profile',
    )
    await expect(page.getByTestId('account-verify-link')).toHaveCount(0)
  })

  test('邮箱未验证的用户中心显示未验证与前往验证入口', async ({ page }) => {
    await mockAuthApi(page, { emailVerifiedAt: null })
    await page.goto('/')
    await submitLogin(page)
    await enterWorkspace(page)

    await page.getByRole('button', { name: 'qa@example.com' }).click()
    await page.getByRole('menuitem', { name: '设置' }).click()
    await page.getByRole('button', { name: '用户中心' }).click()

    await expect(page.getByTestId('account-email-verified')).toHaveText('未验证')
    await expect(page.getByTestId('account-verify-link')).toHaveAttribute(
      'href',
      'http://127.0.0.1:5177/verify',
    )
  })
})
