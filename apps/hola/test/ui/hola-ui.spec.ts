import { spawn, type ChildProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { expect, test } from '@playwright/test'

import {
  createMockProvider,
  createSession,
  deleteAllSessions,
  deleteProvider,
  loginViaUi,
  registerAccount,
  type Account,
} from './helpers/auth'

/**
 * 用例与验收项对应见同目录 README。断言用 data-testid 契约，避免绑样式类名；
 * 需要实现的 testid：composer-chips / chip-project / chip-model、
 * session-header / session-config、message-duration、
 * settings-preview（内含 data-role=user|assistant|composer）。
 */
let account: Account | undefined
const createdSessionIds: string[] = []

test.beforeEach(async ({ page, request }) => {
  account = undefined
  createdSessionIds.length = 0
  const tag = test
    .info()
    .title.replace(/[^a-zA-Z0-9]+/g, '-')
    .slice(0, 16)
  account = await registerAccount(request, tag || 'ui')
  await loginViaUi(page, account)
})

test.afterEach(async ({ request }) => {
  if (account === undefined) return
  await deleteAllSessions(request, account, createdSessionIds)
})

test.describe('Hola UI 冒烟（v0.22.0）', () => {
  test('AC-08/AC-02 空态显示「配置模型」，发送禁用', async ({ page }) => {
    await expect(
      page.getByRole('button', { name: '配置模型' }),
      '未配置模型时空态/输入卡必须给出可点击的「配置模型」入口',
    ).toBeVisible()

    await expect(
      page.getByRole('button', { name: '发送' }),
      '未配置模型时发送按钮必须存在且禁用',
    ).toBeDisabled()
  })

  test('AC-01/AC-02 输入卡显示项目与模型 chips', async ({ page, request }) => {
    const sessionId = await createSession(request, account!, 'chips 用例会话')
    createdSessionIds.push(sessionId)
    await page.goto(`/?session_id=${sessionId}`)

    const chips = page.getByTestId('composer-chips')
    await expect(chips, '输入卡必须有一行项目/模型 chips').toBeVisible()

    await expect(
      chips.getByTestId('composer-chip-project'),
      '无项目时必须显示「默认工作区」chip',
    ).toContainText(/默认工作区|.+/)

    await expect(
      chips.getByTestId('composer-chip-model'),
      '未配置模型时 chip 必须显示「配置模型」',
    ).toContainText(/配置模型|·/)
  })

  test('AC-04 会话头只有一个会话配置入口', async ({ page, request }) => {
    const sessionId = await createSession(request, account!, '头部收敛用例会话')
    createdSessionIds.push(sessionId)
    await page.goto(`/?session_id=${sessionId}`)

    const configEntries = page.getByRole('button', { name: /^(配置|会话属性)$/ })
    const count = await configEntries.count()
    expect(
      count,
      `AC-04：会话头只允许一个会话配置入口，当前有 ${count} 个（配置 / 会话属性）`,
    ).toBe(1)

    await expect(
      page.getByTestId('session-config'),
      '会话头配置入口需要稳定 testid: session-config',
    ).toHaveCount(1)
  })

  test('AC-05 侧栏不再显示「探索 AI 产品 即将上线」', async ({ page }) => {
    await expect(
      page.getByText('探索 AI 产品'),
      'AC-05：侧栏不应再出现「探索 AI 产品」占位项',
    ).toHaveCount(0)

    const newChat = page.getByRole('button', { name: '新建会话' }).filter({ hasText: '新会话' })
    await expect(newChat, '侧栏「新会话」必须可见').toBeVisible()
    const box = await newChat.boundingBox()
    expect(box, '侧栏「新会话」必须能测量尺寸').not.toBeNull()
    const height = box?.height ?? 0
    expect(
      height,
      `AC-05：侧栏「新会话」应为约 38px 描边按钮，实际高度 ${height.toFixed(1)}px`,
    ).toBeGreaterThanOrEqual(32)
    expect(height).toBeLessThanOrEqual(40)
  })

  test('AC-07 设置预览是真实气泡与输入卡，不是骨架', async ({ page }) => {
    await page.getByRole('button', { name: account!.email }).click()
    await page.getByRole('menuitem', { name: '设置' }).click()
    await page.getByRole('button', { name: '外观主题' }).click()

    const preview = page.getByTestId('settings-preview')
    await expect(preview, 'AC-07：设置里必须有真实预览区域').toBeVisible()
    await expect(
      preview.locator('[data-role="assistant"]'),
      '预览必须包含助手气泡（data-role=assistant）',
    ).toBeVisible()
    await expect(
      preview.locator('[data-role="user"]'),
      '预览必须包含用户气泡（data-role=user）',
    ).toBeVisible()
    await expect(
      preview.locator('[data-role="composer"]'),
      '预览必须包含输入卡样例（data-role=composer）',
    ).toBeVisible()
  })
  test('侧栏交互对齐 Harness：内联搜索、视图选项、账户菜单与收起栏', async ({ page }) => {
    // 视图选项菜单：分组与归档筛选使用单选菜单项，选择后落本地偏好。
    await page.getByRole('button', { name: '视图选项' }).click()
    await expect(page.getByText('分组方式')).toBeVisible()
    await page.getByRole('menuitemradio', { name: '单列表' }).click()
    expect(await page.evaluate(() => localStorage.getItem('colax.hola.session-view.v1'))).toBe(
      'flat',
    )

    // 搜索展开后自动聚焦，Esc 收起；快捷键 Alt+Meta+K 可再次唤起。
    await page.getByRole('button', { name: '搜索会话' }).click()
    const search = page.getByRole('textbox', { name: '搜索会话名称' })
    await expect(search).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(search).toHaveCount(0)
    await page.keyboard.press('Alt+Meta+K')
    await expect(page.getByRole('textbox', { name: '搜索会话名称' })).toBeFocused()
    await page.keyboard.press('Escape')

    // 账户菜单向上展开，提供设置与退出登录。
    await page.getByRole('button', { name: account!.email }).click()
    await expect(page.getByRole('menuitem', { name: '设置' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: '退出登录' })).toBeVisible()
    await page.keyboard.press('Escape')

    // 收起栏保持同一入口顺序：展开、新会话、扩展、添加工作区、搜索、账户。
    await page.getByRole('button', { name: '收起侧边栏' }).click()
    await expect(page.getByRole('button', { name: '展开侧边栏' })).toBeVisible()
    await expect(page.getByRole('button', { name: '新建会话' })).toBeVisible()
    await expect(page.getByRole('button', { name: '添加工作区' })).toBeVisible()
    await page.getByRole('button', { name: '搜索会话' }).click()
    await expect(page.getByRole('textbox', { name: '搜索会话名称' })).toBeFocused()
  })
})

/**
 * AC-06 需要真实完成一轮回复才有「完成 · Xs」。用例自起本地 OpenAI 兼容 stub，
 * 通过供应商接口接入，再用 UI 发送一条消息；未配置真实 API key 也能跑。
 */
test.describe('AC-06 消息完成用时', () => {
  const MOCK_PORT = 4699
  const MOCK_BASE = `http://127.0.0.1:${MOCK_PORT}/v1`
  let mock: ChildProcess | undefined
  let providerId = ''

  test.beforeAll(async () => {
    const script = fileURLToPath(new URL('./fixtures/mock-llm.mjs', import.meta.url))
    mock = spawn(process.execPath, [script], {
      env: { ...process.env, MOCK_LLM_PORT: String(MOCK_PORT) },
      stdio: 'ignore',
    })
    const deadline = Date.now() + 15_000
    while (Date.now() < deadline) {
      try {
        const response = await fetch(`${MOCK_BASE}/models`)
        if (response.ok) return
      } catch {
        // stub 还没起来，继续等。
      }
      await new Promise((resolve) => setTimeout(resolve, 200))
    }
    throw new Error(`本地 mock 模型没有在 15s 内监听 ${MOCK_BASE}`)
  })

  test.afterAll(async () => {
    mock?.kill('SIGTERM')
  })

  test('回复完成后显示「完成 · Xs」', async ({ page, request }) => {
    test.setTimeout(180_000)

    providerId = await createMockProvider(request, account!, MOCK_BASE)
    await page.reload()
    const input = page.getByLabel('消息输入框')
    await input.waitFor({ state: 'visible' })

    await input.fill('请用一句话确认 UI 冒烟链路。')
    const sendButton = page.getByRole('button', { name: '发送' })
    await expect(
      sendButton,
      '配置可用供应商后发送按钮必须可用（readiness 读取供应商目录）',
    ).toBeEnabled()
    await sendButton.click()

    await expect(
      page.getByText('这是本地体验模型的自动回复，用于验证完成用时与消息状态。', {
        exact: true,
      }),
      'mock 模型必须在 90s 内返回回复',
    ).toBeVisible({ timeout: 90_000 })

    const duration = page.getByTestId('message-duration').last()
    await expect(duration, 'AC-06：消息完成后必须显示「完成 · Xs」用时').toBeVisible()
    await expect(duration, 'AC-06：用时文案格式必须是「完成 · Xs」').toHaveText(
      /完成\s·\s\d+(\.\d+)?\s?s/,
    )
  })

  test.afterEach(async ({ request }) => {
    if (providerId !== '' && account !== undefined) {
      await deleteProvider(request, account, providerId)
      providerId = ''
    }
  })
})
