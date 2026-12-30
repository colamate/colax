/**
 * @name auth-loop.spec.ts
 * @description 自动化测试：v0.72.1 注册验证码闭环、错误拦截、第三方登录与用户中心。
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
  readonly registerFailFirst?: boolean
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
  let registerAttempts = 0
  let lastRegisterBody: Record<string, unknown> = {}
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
  await page.route('**/auth/email/code', (route) => {
    const body = route.request().postDataJSON() as { email: string }
    return route.fulfill(
      json({ verification: { email: body.email, expiresIn: 600, channel: 'code' } }),
    )
  })
  await page.route('**/auth/register', (route) => {
    lastRegisterBody = route.request().postDataJSON() as Record<string, unknown>
    registerAttempts += 1
    if (options.registerFailFirst === true && registerAttempts === 1) {
      return route.fulfill(
        json({ error: { code: 'INVALID_VERIFICATION_CODE', message: '验证码错误' } }, 400),
      )
    }
    return route.fulfill(
      json(
        {
          user: {
            id: 'u-1',
            email: String(lastRegisterBody.email),
            displayName: String(lastRegisterBody.displayName ?? lastRegisterBody.username ?? ''),
            status: 'active',
            createdAt: '2026-01-01T00:00:00Z',
            emailVerifiedAt: verifiedAt,
          },
          tokens: TOKENS,
        },
        201,
      ),
    )
  })
  await page.route('**/auth/login', (route) =>
    route.fulfill(json({ user: { id: 'u-1', email: 'qa@example.com' }, tokens: TOKENS })),
  )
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
  test('注册页有发送验证码与验证码输入，且无第三方登录入口', async ({ page }) => {
    await mockAuthApi(page)
    await page.goto('/')
    await expect(page.getByRole('tab', { name: '验证邮箱' })).toHaveCount(0)
    await expect(page.getByTestId('oauth-google')).toBeVisible()
    await expect(page.getByTestId('oauth-github')).toBeDisabled()

    await page.getByRole('tab', { name: '注册' }).click()
    await expect(page.getByLabel('用户名')).toBeVisible()
    await expect(page.getByTestId('register-code')).toBeVisible()
    await expect(page.getByTestId('send-register-code')).toBeDisabled()
    await expect(page.getByTestId('oauth-google')).toHaveCount(0)
    await expect(page.getByTestId('oauth-github')).toHaveCount(0)

    await page.locator('#email').fill('new@example.com')
    await expect(page.getByTestId('send-register-code')).toBeDisabled()
    await page.locator('#displayName').fill('新用户')
    await expect(page.getByTestId('send-register-code')).toBeDisabled()
    await page.locator('#password').fill('password-123')
    await expect(page.getByTestId('send-register-code')).toBeEnabled()
    await expect(page.getByText('仅最新一条验证码可用')).toHaveCount(0)
  })

  test('移动端登录页第三方按钮在卡片内，注册页按钮后无多余空白', async ({ browser }) => {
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

    await page.getByRole('tab', { name: '注册' }).click()
    const registerCard = await page.getByTestId('login-card').boundingBox()
    const registerButton = await page
      .getByRole('button', { name: '注册', exact: true })
      .boundingBox()
    expect(registerButton!.y + registerButton!.height).toBeLessThanOrEqual(
      registerCard!.y + registerCard!.height,
    )
    expect(
      registerCard!.y + registerCard!.height - (registerButton!.y + registerButton!.height),
    ).toBeLessThan(36)
    await context.close()
  })

  test('发送验证码后倒计时 1 分钟，携带用户名/邮箱/密码/验证码注册成功', async ({ page }) => {
    await mockAuthApi(page)
    await page.goto('/')
    await page.getByRole('tab', { name: '注册' }).click()
    await page.locator('#displayName').fill('新用户')
    await page.locator('#email').fill('new@example.com')
    await page.locator('#password').fill('password-123')

    const codeRequest = page.waitForRequest((request) => request.url().includes('/auth/email/code'))
    await page.getByTestId('send-register-code').click()
    expect((await codeRequest).postDataJSON()).toEqual({ email: 'new@example.com' })
    await expect(page.getByTestId('send-register-code')).toContainText('重新发送（')
    await expect(page.getByTestId('send-register-code')).toBeDisabled()

    await page.getByTestId('register-code').fill('123456')
    const registerRequest = page.waitForRequest((request) =>
      request.url().includes('/auth/register'),
    )
    await page.getByRole('button', { name: '注册', exact: true }).click()
    expect((await registerRequest).postDataJSON()).toEqual({
      email: 'new@example.com',
      password: 'password-123',
      displayName: '新用户',
      code: '123456',
    })
    await enterWorkspace(page)
  })

  test('验证码错误时注册失败不登录，修正验证码后注册成功', async ({ page }) => {
    await mockAuthApi(page, { registerFailFirst: true })
    await page.goto('/')
    await page.getByRole('tab', { name: '注册' }).click()
    await page.locator('#displayName').fill('新用户')
    await page.locator('#email').fill('new@example.com')
    await page.locator('#password').fill('password-123')
    await page.getByTestId('send-register-code').click()
    await page.getByTestId('register-code').fill('000000')
    await page.getByRole('button', { name: '注册', exact: true }).click()

    await expect(page.getByRole('alert')).toContainText('验证码')
    await expect(page.getByLabel('消息输入框')).toHaveCount(0)

    await page.getByTestId('register-code').fill('123456')
    await page.getByRole('button', { name: '注册', exact: true }).click()
    await enterWorkspace(page)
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
