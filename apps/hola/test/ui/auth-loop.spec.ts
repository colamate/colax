/**
 * @name auth-loop.spec.ts
 * @description 自动化测试：v0.72.0 新认证闭环（注册待验证、未验证拦截、第三方登录与用户中心）。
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
  readonly loginStatus?: number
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
  await page.route('**/auth/register', (route) =>
    route.fulfill(
      json(
        {
          user: { id: 'u-new', email: 'new@example.com' },
          verification: { email: 'new@example.com', expiresIn: 600, channel: 'code-and-link' },
        },
        201,
      ),
    ),
  )
  await page.route('**/auth/login', (route) => {
    if (options.loginStatus === 403) {
      return route.fulfill(
        json({ error: { code: 'EMAIL_NOT_VERIFIED', message: 'Email is not verified' } }, 403),
      )
    }
    return route.fulfill(json({ user: { id: 'u-1', email: 'qa@example.com' }, tokens: TOKENS }))
  })
  await page.route('**/auth/email/verify', (route) =>
    route.fulfill(
      json({
        user: { id: 'u-1', email: 'new@example.com', emailVerifiedAt: '2026-01-01T00:00:00Z' },
        tokens: TOKENS,
      }),
    ),
  )
  await page.route('**/auth/email/resend', (route) => route.fulfill({ status: 204, body: '' }))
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

test.describe('Hola 新认证闭环', () => {
  test('注册后进入待验证态，提交 6 位验证码即登录', async ({ page }) => {
    await mockAuthApi(page)
    await page.goto('/')
    await expect(page.getByRole('tab', { name: '验证邮箱' })).toBeDisabled()

    await page.getByRole('tab', { name: '注册' }).click()
    await page.locator('#email').fill('new@example.com')
    await page.locator('#password').fill('password-123')
    await page.getByRole('button', { name: '注册并发送验证码' }).click()

    await expect(page.getByTestId('verify-email')).toHaveText('new@example.com')
    await expect(page.getByTestId('verify-resend')).toContainText('重新发送（')

    await page.getByTestId('verify-code').fill('123456')
    await page.getByTestId('verify-submit').click()
    await enterWorkspace(page)
  })

  test('未验证登录被 403 拦截并转入验证态，可重发验证码后登录', async ({ page }) => {
    await mockAuthApi(page, { loginStatus: 403 })
    await page.goto('/')
    await page.locator('#email').fill('pending@example.com')
    await page.locator('#password').fill('password-123')
    await page.getByRole('button', { name: '登录', exact: true }).click()

    await expect(page.getByTestId('verify-email')).toHaveText('pending@example.com')
    await expect(page.getByText('该邮箱尚未完成验证')).toBeVisible()
    await expect(page.getByTestId('verify-resend')).toBeEnabled()
    await page.getByTestId('verify-resend').click()
    await expect(page.getByTestId('verify-resend')).toContainText('重新发送（')

    await page.getByTestId('verify-code').fill('654321')
    await page.getByTestId('verify-submit').click()
    await enterWorkspace(page)
  })

  test('第三方登录按钮按配置呈现；已配置供应商跳转授权入口', async ({ page }) => {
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
    expect((await start).url()).toBe(`${apiBase}/auth/oauth/google/start?mode=login&redirect=%2F`)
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

  test('用户中心展示邮箱验证状态、第三方绑定与个人中心外链', async ({ page }) => {
    await mockAuthApi(page)
    await page.goto('/')
    await page.locator('#email').fill('qa@example.com')
    await page.locator('#password').fill('password-123')
    await page.getByRole('button', { name: '登录', exact: true }).click()
    await enterWorkspace(page)

    await page.getByRole('button', { name: 'qa@example.com' }).click()
    await page.getByRole('menuitem', { name: '设置' }).click()
    await page.getByRole('button', { name: '用户中心' }).click()

    await expect(page.getByTestId('account-email-verified')).toHaveText('已验证')
    await expect(page.getByTestId('account-oauth-google')).toHaveText('已绑定')
    await expect(page.getByTestId('account-oauth-github')).toHaveText('未绑定')
    await expect(page.getByTestId('account-ucenter-link')).toHaveAttribute(
      'href',
      'http://127.0.0.1:5177/profile',
    )
    await expect(page.getByTestId('account-verify-link')).toHaveCount(0)
  })

  test('邮箱未验证的用户中心显示未验证与前往验证入口', async ({ page }) => {
    await mockAuthApi(page, { emailVerifiedAt: null })
    await page.goto('/')
    await page.locator('#email').fill('qa@example.com')
    await page.locator('#password').fill('password-123')
    await page.getByRole('button', { name: '登录', exact: true }).click()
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
