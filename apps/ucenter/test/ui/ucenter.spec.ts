/**
 * @name ucenter.spec.ts
 * @description 用户中心 Playwright UI 用例：通过 page.route mock `/colax-api/**` 覆盖主链路。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { expect, test, type Page, type Route } from '@playwright/test'

const API_PATTERN = '**/colax-api/**'

const TOKENS = {
  accessToken: 'access-demo',
  refreshToken: 'refresh-demo',
  tokenType: 'Bearer',
  expiresIn: 3600,
}
const USER = {
  id: 'usr_demo',
  email: 'demo@example.com',
  displayName: 'Demo',
  status: 'active',
  createdAt: '2026-12-01T00:00:00.000Z',
  avatarUrl: null,
  emailVerifiedAt: '2026-12-01T00:00:00.000Z',
}

interface MockState {
  verified: boolean
  email: string
  displayName: string
  githubUrl: string | null
  country: string | null
  bio: string | null
  googleConnected: boolean
  githubConnected: boolean
  lastUnbindError?: string
  providerConfigured: boolean
  workExperience: unknown[]
  education: unknown[]
}

function defaultState(): MockState {
  return {
    verified: true,
    email: USER.email,
    displayName: USER.displayName,
    githubUrl: null,
    country: null,
    bio: null,
    googleConnected: true,
    githubConnected: true,
    providerConfigured: true,
    workExperience: [],
    education: [],
  }
}

function userBody(state: MockState) {
  return {
    ...USER,
    email: state.email,
    displayName: state.displayName,
    emailVerifiedAt: state.verified ? USER.emailVerifiedAt : null,
  }
}

function meBody(state: MockState) {
  return {
    user: userBody(state),
    roles: [],
    permissions: [],
    profile: {
      displayName: state.displayName,
      githubUrl: state.githubUrl,
      country: state.country,
      workExperience: state.workExperience,
      education: state.education,
      bio: state.bio,
    },
    oauth: [
      {
        provider: 'google',
        connected: state.googleConnected,
        email: state.googleConnected ? 'demo@gmail.com' : null,
        connectedAt: state.googleConnected ? USER.createdAt : null,
      },
      {
        provider: 'github',
        connected: state.githubConnected,
        email: state.githubConnected ? 'demo@github.com' : null,
        connectedAt: state.githubConnected ? USER.createdAt : null,
      },
    ],
  }
}

function providersBody(state: MockState) {
  return {
    providers: (['google', 'github'] as const).map((provider) => ({
      provider,
      configured: state.providerConfigured,
      connected: provider === 'google' ? state.googleConnected : state.githubConnected,
    })),
  }
}

async function fulfill(route: Route, status: number, body?: unknown) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: body === undefined ? '' : JSON.stringify(body),
  })
}

/** 安装统一的 `/colax-api/**` mock，所有测试无需真实后端。 */
async function installApiMock(page: Page, state: MockState = defaultState()) {
  await page.route(API_PATTERN, async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace(/^\/colax-api/, '')
    const method = route.request().method()
    const body = route.request().postDataJSON() as Record<string, unknown> | undefined

    if (path === '/auth/oauth/providers' && method === 'GET') {
      return fulfill(route, 200, providersBody(state))
    }
    if (path === '/auth/login' && method === 'POST') {
      if (body?.email === state.email && body?.password === 'password123') {
        if (!state.verified) {
          return fulfill(route, 403, { error: { code: 'EMAIL_NOT_VERIFIED' } })
        }
        return fulfill(route, 200, { user: userBody(state), tokens: TOKENS })
      }
      return fulfill(route, 401, { error: { code: 'INVALID_CREDENTIALS' } })
    }
    if (path === '/auth/email/code' && method === 'POST') {
      const email = String(body?.email ?? state.email)
      return fulfill(route, 200, {
        verification: { email, expiresIn: 600, channel: 'code' },
      })
    }
    if (path === '/auth/register' && method === 'POST') {
      if (body?.code !== '123456') {
        return fulfill(route, 400, { error: { code: 'INVALID_VERIFICATION_CODE' } })
      }
      state.email = String(body?.email ?? state.email)
      state.displayName = String(body?.displayName ?? body?.username ?? state.displayName)
      state.verified = true
      return fulfill(route, 201, { user: userBody(state), tokens: TOKENS })
    }
    if (path === '/auth/email/verify' && method === 'POST') {
      if (body?.code === '123456' || typeof body?.token === 'string') {
        state.verified = true
        return fulfill(route, 200, { user: userBody(state), tokens: TOKENS })
      }
      return fulfill(route, 400, { error: { code: 'INVALID_VERIFICATION_CODE' } })
    }
    if (path === '/auth/email/resend' && method === 'POST') {
      return fulfill(route, 204)
    }
    if (path === '/auth/oauth/ticket' && method === 'POST') {
      if (body?.ticket === 'one-time-ticket') {
        return fulfill(route, 200, { user: userBody(state), tokens: TOKENS })
      }
      return fulfill(route, 400, { error: { code: 'OAUTH_TICKET_INVALID' } })
    }
    if (path === '/auth/logout' && method === 'POST') {
      return fulfill(route, 204)
    }
    if (path === '/me' && method === 'GET') {
      if (route.request().headers().authorization !== 'Bearer access-demo') {
        return fulfill(route, 401, { error: { code: 'UNAUTHORIZED' } })
      }
      return fulfill(route, 200, meBody(state))
    }
    if (path === '/me/profile' && method === 'PATCH') {
      state.displayName = String(body?.displayName ?? state.displayName)
      state.githubUrl = (body?.githubUrl as string | null | undefined) ?? state.githubUrl
      state.country = (body?.country as string | null | undefined) ?? state.country
      state.bio = (body?.bio as string | null | undefined) ?? state.bio
      state.workExperience = Array.isArray(body?.workExperience)
        ? body.workExperience
        : state.workExperience
      state.education = Array.isArray(body?.education) ? body.education : state.education
      return fulfill(route, 200, { profile: meBody(state).profile, oauth: meBody(state).oauth })
    }
    if (path === '/auth/email/change-request' && method === 'POST') {
      state.email = String(body?.newEmail ?? state.email)
      return fulfill(route, 204)
    }
    if (path === '/auth/email/change-confirm' && method === 'POST') {
      state.verified = true
      return fulfill(route, 200, { user: userBody(state) })
    }
    if (path.startsWith('/auth/oauth/') && method === 'DELETE') {
      if (state.lastUnbindError !== undefined) {
        return fulfill(route, 400, { error: { code: state.lastUnbindError } })
      }
      if (path.includes('google')) state.googleConnected = false
      if (path.includes('github')) state.githubConnected = false
      return fulfill(route, 204)
    }
    return fulfill(route, 404, { error: { code: 'NOT_FOUND' } })
  })
}

async function login(page: Page) {
  await page.goto('/')
  await page.getByLabel('邮箱', { exact: true }).fill('demo@example.com')
  await page.getByLabel('密码').fill('password123')
  await page
    .getByRole('region', { name: '账号认证' })
    .getByRole('button', { name: '登录', exact: true })
    .click()
  await expect(page).toHaveURL(/\/profile$/)
}

test.describe('用户中心认证', () => {
  test('邮箱密码登录写入 Cookie 并进入个人中心', async ({ page }) => {
    await installApiMock(page)
    await login(page)
    await expect(page.getByRole('heading', { name: '个人中心' })).toBeVisible()
    await expect(page.getByText('demo@example.com').first()).toBeVisible()
    const cookies = await page.context().cookies()
    const auth = cookies.find((item) => item.name === 'colax.auth.v1')
    expect(auth?.value).toContain('access-demo')
  })

  test('注册页发送验证码后倒计时 1 分钟，携带用户名与最新验证码注册并登录', async ({ page }) => {
    const state = defaultState()
    state.verified = false
    state.email = 'new@example.com'
    await installApiMock(page, state)
    await page.goto('/')
    await page.getByRole('tab', { name: '注册' }).click()
    await expect(page.getByRole('button', { name: '使用 Google 继续' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: '使用 GitHub 继续' })).toHaveCount(0)

    await page.getByLabel('邮箱', { exact: true }).fill('new@example.com')
    await expect(page.getByTestId('send-register-code')).toBeDisabled()
    await page.getByLabel('用户名').fill('新用户')
    await expect(page.getByTestId('send-register-code')).toBeDisabled()
    await page.getByLabel('密码').fill('password123')
    await expect(page.getByTestId('send-register-code')).toBeEnabled()
    await expect(page.getByText('仅最新一条验证码可用')).toHaveCount(0)
    await page.getByTestId('send-register-code').click()
    await expect(page.getByTestId('send-register-code')).toContainText('重新发送（')
    await expect(page.getByTestId('send-register-code')).toBeDisabled()

    await page.getByTestId('register-code').fill('123456')
    await page.getByRole('button', { name: '注册', exact: true }).click()
    await expect(page).toHaveURL(/\/profile$/)
    await expect(page.getByRole('heading', { name: '个人中心' })).toBeVisible()
    await expect(page.getByLabel('用户名')).toHaveValue('新用户')
  })

  test('注册验证码错误时注册失败且不登录', async ({ page }) => {
    const state = defaultState()
    state.verified = false
    await installApiMock(page, state)
    await page.goto('/')
    await page.getByRole('tab', { name: '注册' }).click()
    await page.getByLabel('邮箱', { exact: true }).fill('wrong@example.com')
    await page.getByLabel('用户名').fill('新用户')
    await page.getByLabel('密码').fill('password123')
    await page.getByTestId('send-register-code').click()
    await page.getByTestId('register-code').fill('000000')
    await page.getByRole('button', { name: '注册', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('验证码')
    await expect(page).toHaveURL(/\/$/)
  })

  test('未验证邮箱登录被拦截并给出中文错误', async ({ page }) => {
    const state = defaultState()
    state.verified = false
    await installApiMock(page, state)
    await page.goto('/')
    await page.getByLabel('邮箱', { exact: true }).fill('demo@example.com')
    await page.getByLabel('密码').fill('password123')
    await page
      .getByRole('region', { name: '账号认证' })
      .getByRole('button', { name: '登录', exact: true })
      .click()
    await expect(page.getByText(/邮箱尚未验证/)).toBeVisible()
  })

  test('第三方登录按钮在未配置时禁用并给出说明', async ({ page }) => {
    const state = defaultState()
    state.providerConfigured = false
    await installApiMock(page, state)
    await page.goto('/')
    await expect(page.getByRole('button', { name: '使用 Google 继续' })).toBeDisabled()
    await expect(page.getByRole('button', { name: '使用 GitHub 继续' })).toBeDisabled()
    await expect(page.getByText('第三方登录暂未开放')).toBeVisible()
  })

  test('OAuth 回调票据换取登录态并进入个人中心', async ({ page }) => {
    await installApiMock(page)
    await page.goto(
      '/auth/callback#ticket=one-time-ticket&provider=google&mode=login&redirect=%2Fprofile',
    )
    await expect(page).toHaveURL(/\/profile$/)
    await expect(page.getByRole('heading', { name: '个人中心' })).toBeVisible()
  })
})

test.describe('个人中心资料与账号管理', () => {
  test('资料编辑保存后刷新 /me 并保持持久化', async ({ page }) => {
    const state = defaultState()
    await installApiMock(page, state)
    await login(page)
    await page.getByLabel('用户名', { exact: true }).fill('Alice')
    await page.getByLabel('GitHub 地址').fill('https://github.com/alice/')
    await page.getByLabel('个人详情').fill('热爱开源与 AI 工作台')
    await page.getByRole('button', { name: '添加经历' }).first().click()
    await page.getByLabel('公司').fill('Colax')
    await page.getByLabel('职位').fill('Engineer')
    await page.getByRole('button', { name: '保存资料' }).click()
    await expect(page.getByText('资料已保存')).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('用户名', { exact: true })).toHaveValue('Alice')
    await expect(page.getByLabel('GitHub 地址')).toHaveValue('https://github.com/alice')
    await expect(page.getByLabel('个人详情')).toHaveValue('热爱开源与 AI 工作台')
    await expect(page.getByLabel('公司')).toHaveValue('Colax')
  })

  test('GitHub 地址非法时给出字段级校验错误', async ({ page }) => {
    await installApiMock(page)
    await login(page)
    await page.getByLabel('GitHub 地址').fill('https://evil.com/alice')
    await page.getByRole('button', { name: '保存资料' }).click()
    await expect(page.getByText('请输入 https://github.com/<用户名> 或留空')).toBeVisible()
  })

  test('展示 Google/GitHub 绑定状态，解绑二次确认与 LAST_LOGIN_METHOD 提示', async ({ page }) => {
    const state = defaultState()
    state.githubConnected = false
    await installApiMock(page, state)
    await login(page)
    const oauth = page.getByRole('region', { name: '第三方账号' })
    await expect(oauth.getByText('已绑定')).toHaveCount(1)
    await expect(oauth.getByRole('button', { name: '绑定 GitHub' })).toBeVisible()
    await expect(oauth.getByRole('button', { name: '解绑 Google' })).toBeVisible()
    await oauth.getByRole('button', { name: '解绑 Google' }).click()
    await expect(oauth.getByText('确认解绑 Google？')).toBeVisible()
    state.lastUnbindError = 'LAST_LOGIN_METHOD'
    await oauth.getByRole('button', { name: '确认解绑' }).click()
    await expect(oauth.getByText(/至少需保留一种登录方式/)).toBeVisible()
    state.lastUnbindError = undefined
    await oauth.getByRole('button', { name: '解绑 Google' }).click()
    await oauth.getByRole('button', { name: '确认解绑' }).click()
    await expect(oauth.getByText('已解绑 Google')).toBeVisible()
  })

  test('退出登录清理本地登录态并返回登录页', async ({ page }) => {
    await installApiMock(page)
    await login(page)
    await page.getByRole('button', { name: '退出登录' }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('heading', { name: '登录 Hola 账号' })).toBeVisible()
    const cookies = await page.context().cookies()
    expect(cookies.find((item) => item.name === 'colax.auth.v1')).toBeUndefined()
  })
})
