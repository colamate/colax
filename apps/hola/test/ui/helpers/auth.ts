/**
 * @name auth.ts
 * @description Server 地址；与 5175 同机，默认 3000。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { APIRequestContext, Page } from '@playwright/test'

/** Server 地址；与 5175 同机，默认 3000。 */
export const API_URL = process.env.HOLA_API_URL ?? 'http://127.0.0.1:3000'

/** 测试账号密码：满足服务端 8 位下限。 */
export const TEST_PASSWORD = 'password-123'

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
 * 通过注册接口创建唯一测试账号；UI 登录仍走真实表单。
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
    tokens: { accessToken: string }
  }
  return {
    email,
    password: TEST_PASSWORD,
    userId: body.user.id,
    accessToken: body.tokens.accessToken,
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
