/**
 * @name auth.ts
 * @description Server 地址；与 5175 同机，默认 3000。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'

import type { APIRequestContext, Page } from '@playwright/test'

/** Server 地址；与 5175 同机，默认 3000。 */
export const API_URL = process.env.HOLA_API_URL ?? 'http://127.0.0.1:3000'

/** 测试账号密码：满足服务端 8 位下限。 */
export const TEST_PASSWORD = 'password-123'

/**
 * 开发态 console 邮件日志路径或固定验证码，供 UI 冒烟完成邮箱校验。
 *
 * v0.72.0 起注册不再签发 token，必须先提交 6 位验证码；服务端开发态把验证码
 * 打印到日志 `[auth][verify-mail] to=... code=...`，测试通过该文件读取真实验证码。
 */
const VERIFY_CODE_ENV = process.env.HOLA_TEST_VERIFICATION_CODE
const MAIL_LOG_FILE = process.env.HOLA_TEST_MAIL_FILE

async function readVerificationCode(email: string): Promise<string> {
  if (VERIFY_CODE_ENV !== undefined && VERIFY_CODE_ENV !== '') return VERIFY_CODE_ENV
  if (MAIL_LOG_FILE === undefined || MAIL_LOG_FILE === '') {
    throw new Error(
      '邮箱校验 UI 用例需要 HOLA_TEST_MAIL_FILE（指向 Server console 邮件日志）或 HOLA_TEST_VERIFICATION_CODE',
    )
  }
  const deadline = Date.now() + 10_000
  while (Date.now() < deadline) {
    const text = readFileSync(MAIL_LOG_FILE, 'utf8')
    const lines = text.split('\n').filter((line) => line.includes(`to=${email} code=`))
    const last = lines.at(-1)
    const code = last?.match(/code=(\d{6})/)?.[1]
    if (code !== undefined) return code
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  throw new Error(`在 ${MAIL_LOG_FILE} 中未找到 ${email} 的 6 位验证码`)
}

export interface Account {
  email: string
  password: string
  userId: string
  accessToken: string
}

function authHeaders(account: Account): Record<string, string> {
  return { authorization: `Bearer ${account.accessToken}` }
}

/**
 * 通过注册接口创建唯一测试账号并完成邮箱校验；UI 登录仍走真实表单。
 *
 * v0.72.0 起 `/auth/register` 只返回 `{ user, verification }`，既不给 token 也不允许
 * 未验证登录；因此这里读取开发态邮件验证码并调用 `/auth/email/verify` 换取访问令牌，
 * 供后续 API 建会话/清理使用。
 * 账号邮箱带时间戳与随机串，避免与人工/其他测试账号冲突。
 */
export async function registerAccount(request: APIRequestContext, tag: string): Promise<Account> {
  const email = `ui-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@colax.ui.test`
  const response = await request.post(`${API_URL}/auth/register`, {
    data: { email, password: TEST_PASSWORD, displayName: `UI 冒烟 ${tag}` },
  })
  if (!response.ok()) {
    throw new Error(`注册测试账号失败（${response.status()}）：${await response.text()}`)
  }
  const body = (await response.json()) as {
    user: { id: string }
    verification: { email: string }
  }
  const code = await readVerificationCode(email)
  const verified = await request.post(`${API_URL}/auth/email/verify`, {
    data: { email: body.verification.email, code },
  })
  if (!verified.ok()) {
    throw new Error(`验证测试账号失败（${verified.status()}）：${await verified.text()}`)
  }
  const tokens = (await verified.json()) as { tokens: { accessToken: string } }
  return {
    email,
    password: TEST_PASSWORD,
    userId: body.user.id,
    accessToken: tokens.tokens.accessToken,
  }
}

/** 用真实登录表单进入工作台（先清掉浏览器里的旧登录态）。 */
export async function loginViaUi(page: Page, account: Account): Promise<void> {
  await page.context().clearCookies()
  await page.addInitScript(() => {
    window.localStorage.clear()
  })
  await page.goto('/')
  await page.locator('#email').fill(account.email)
  await page.locator('#password').fill(account.password)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await page.getByLabel('消息输入框').waitFor({ state: 'visible', timeout: 15_000 })
}

/** 直接建会话，供「打开已有会话」类用例使用。 */
export async function createSession(
  request: APIRequestContext,
  account: Account,
  title: string,
): Promise<string> {
  const response = await request.post(`${API_URL}/sessions`, {
    headers: authHeaders(account),
    data: { title },
  })
  if (!response.ok()) {
    throw new Error(`创建测试会话失败（${response.status()}）：${await response.text()}`)
  }
  const body = (await response.json()) as { session: { id: string } }
  return body.session.id
}

/** 添加一个指向本地 mock 的 OpenAI 兼容供应商，返回 id。 */
export async function createMockProvider(
  request: APIRequestContext,
  account: Account,
  baseUrl: string,
): Promise<string> {
  const response = await request.post(`${API_URL}/openbot/providers`, {
    headers: authHeaders(account),
    data: {
      kind: 'custom',
      label: 'UI 冒烟模型',
      baseUrl,
      apiKey: 'ui-test-key',
      model: 'mock-chat',
      isDefault: true,
      enabled: true,
    },
  })
  if (!response.ok()) {
    throw new Error(`创建测试供应商失败（${response.status()}）：${await response.text()}`)
  }
  const body = (await response.json()) as { provider: { id: string } }
  return body.provider.id
}

export async function deleteProvider(
  request: APIRequestContext,
  account: Account,
  providerId: string,
): Promise<void> {
  await request.delete(`${API_URL}/openbot/providers/${providerId}`, {
    headers: authHeaders(account),
  })
}

/** 删除一个会话；会话不存在（已删）时静默忽略。 */
export async function deleteSession(
  request: APIRequestContext,
  account: Account,
  sessionId: string,
): Promise<void> {
  await request.delete(`${API_URL}/sessions/${sessionId}`, { headers: authHeaders(account) })
}

/**
 * 清理本次测试创建的会话（删除会话也会停掉对应运行时）。
 *
 * 注意：`GET /sessions` 会过滤「没有任何用户消息」的空会话（U-01），
 * 只靠列表清理会漏掉 API 直接建的空会话，所以调用方要用 `extraIds` 传入已知 id。
 * 账号本身没有自助删除接口，只能保留；邮箱是唯一的一次性账号。
 */
export async function deleteAllSessions(
  request: APIRequestContext,
  account: Account,
  extraIds: readonly string[] = [],
): Promise<void> {
  const ids = new Set<string>(extraIds)
  const response = await request.get(`${API_URL}/sessions`, {
    headers: authHeaders(account),
  })
  if (response.ok()) {
    const body = (await response.json()) as { sessions: Array<{ id: string }> }
    for (const session of body.sessions) ids.add(session.id)
  }
  for (const id of ids) {
    await deleteSession(request, account, id)
  }
}
