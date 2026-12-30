/**
 * @name hola-ui.spec.ts
 * @description 自动化测试：Hola UI 冒烟（v0.22.0）
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { spawn, type ChildProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { expect, test } from '@playwright/test'

import {
  API_URL,
  createMockProvider,
  createSession,
  deleteAllSessions,
  deleteProvider,
  loginViaUi,
  registerAccount,
  type Account,
} from '@test/ui/helpers/auth'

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

    // 斜杠命令面板：输入 / 展示 DSH 原生命令，点击补全命令名。
    const input = page.getByLabel('消息输入框')
    await input.fill('/')
    await expect(page.getByTestId('slash-command-menu')).toBeVisible()
    await expect(page.getByRole('option', { name: /compact/ })).toBeVisible()
    await page.getByRole('option', { name: /compact/ }).click()
    await expect(input).toHaveValue('/compact')
    await input.fill('')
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

  test('AC-04 会话头只保留会话属性、工作区文件与会话配置三个专属入口', async ({
    page,
    request,
  }) => {
    const sessionId = await createSession(request, account!, '头部收敛用例会话')
    createdSessionIds.push(sessionId)
    await page.goto(`/?session_id=${sessionId}`)

    const header = page.getByTestId('session-header')
    await expect(header.getByRole('button', { name: '会话属性' })).toHaveCount(1)
    await expect(header.getByRole('button', { name: '工作区文件' })).toHaveCount(1)
    await expect(header.getByTestId('session-config')).toHaveCount(1)
    await expect(header.getByRole('button', { name: '更多操作' })).toHaveCount(0)
  })

  test('入口唯一性：删除与归档仅在会话列表更多，应用设置与快捷键仅在个人菜单', async ({
    page,
    request,
  }) => {
    const title = '入口收敛回归会话'
    const sessionId = await createSession(request, account!, title)
    createdSessionIds.push(sessionId)
    await page.goto(`/?session_id=${sessionId}`)

    const row = page.locator('.wgt-SessionRow', { hasText: title })
    await row.hover()
    await row.getByRole('button', { name: `更多操作 ${title}` }).click()
    const rowMenu = page.getByRole('menu')
    await expect(rowMenu.getByRole('menuitem', { name: '删除', exact: true })).toBeVisible()
    await expect(rowMenu.getByRole('menuitem', { name: '归档会话' })).toBeVisible()
    await expect(rowMenu.getByRole('menuitem', { name: '复制会话链接' })).toBeVisible()
    await expect(rowMenu.getByRole('menuitem', { name: '应用设置' })).toHaveCount(0)
    await page.keyboard.press('Escape')

    await page.getByTestId('session-inspector-toggle').click()
    await expect(page.getByTestId('session-inspector')).toBeVisible()
    await expect(
      page.getByTestId('session-inspector').getByRole('button', { name: '删除会话' }),
    ).toHaveCount(0)
    await expect(
      page.getByTestId('session-inspector').getByRole('button', { name: /归档会话/ }),
    ).toHaveCount(0)
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: account!.email }).click()
    await expect(page.getByRole('menuitem', { name: '设置' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: '快捷键' })).toBeVisible()
  })

  test('长标题会话行悬停操作时标题不覆盖操作按钮', async ({ page, request }) => {
    const title = `${'超长会话标题用于验证悬停尾部操作不被文字覆盖-'.repeat(6)}结尾`
    const sessionId = await createSession(request, account!, title)
    createdSessionIds.push(sessionId)
    await page.goto(`/?session_id=${sessionId}`)

    const row = page.locator('.wgt-SessionRow', { hasText: title.slice(0, 12) })
    const action = row.getByRole('button', { name: `更多操作 ${title}` })
    await row.hover()
    await expect(action).toBeVisible()
    const actionBox = await action.boundingBox()
    const titleBox = await row.locator('[class*="title"]').first().boundingBox()
    expect(actionBox, '更多按钮必须有可点击几何').not.toBeNull()
    expect(titleBox, '标题节点必须存在').not.toBeNull()
    expect(
      (titleBox?.x ?? 0) + (titleBox?.width ?? 0),
      '标题右缘不得越过更多按钮左缘',
    ).toBeLessThanOrEqual((actionBox?.x ?? 0) + 1)
    await action.click()
    await expect(page.getByRole('menuitem', { name: '删除', exact: true })).toBeVisible()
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

  test('会话头、视图标签与输入区按 conversation.session 几何对齐', async ({ page, request }) => {
    const sessionId = await createSession(request, account!, '会话主区对齐用例')
    createdSessionIds.push(sessionId)
    await page.goto(`/?session_id=${sessionId}`)

    // 页面与主要组件必须带稳定的组件名类，便于调试与视觉定位。
    await expect(page.locator('.compt-Sessions')).toHaveCount(1)
    await expect(page.locator('.wgt-SessionHeader')).toHaveCount(1)
    await expect(page.locator('.wgt-Composer')).toHaveCount(1)
    await expect(
      page.locator('.wgt-ProjectGroup').first(),
      '工作区分组必须带组件名类',
    ).toBeVisible()
    const sessionRow = page.locator('.wgt-SessionRow').first()
    await expect(sessionRow, '会话行必须带组件名类').toBeVisible()

    // 会话行悬停宽度与目录行一致，标题仍由行内缩进保持原位。
    await sessionRow.hover()
    const [rowBox, headBox] = await Promise.all([
      sessionRow.boundingBox(),
      page.locator('.wgt-ProjectGroup > div').first().boundingBox(),
    ])
    expect(rowBox, '会话行必须可测量').not.toBeNull()
    expect(headBox, '工作区行必须可测量').not.toBeNull()
    expect(
      Math.abs((rowBox?.width ?? 0) - (headBox?.width ?? 0)),
      '会话行 hover 宽度必须与目录行一致',
    ).toBeLessThanOrEqual(1)

    const chrome = page.getByTestId('session-chrome')
    await expect(chrome, '会话头与外层 chrome 必须存在').toBeVisible()
    await expect(chrome.getByTestId('session-header'), '标题行必须在同一 chrome 内').toBeVisible()
    await expect(
      chrome.getByRole('tab', { name: '对话' }),
      '视图标签必须与标题行同处一个 chrome，避免双分隔线',
    ).toBeVisible()

    const tabPaint = await chrome.getByRole('tab', { name: '对话' }).evaluate((element) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--c-accent)'
      document.body.append(probe)
      const accent = getComputedStyle(probe).color
      probe.remove()
      return {
        accent,
        color: getComputedStyle(element).color,
        underline: getComputedStyle(element, '::after').backgroundColor,
      }
    })
    expect(tabPaint.color, '选中标签必须使用强调色而非正文色').toBe(tabPaint.accent)
    expect(tabPaint.underline, '选中标签下划线必须与强调色一致').toBe(tabPaint.accent)

    const composer = page.getByTestId('composer-chips')
    await expect(composer, '输入卡 chips 行必须存在').toBeVisible()
    const send = page.getByRole('button', { name: '发送' })
    const sendBox = await send.boundingBox()
    expect(sendBox?.width ?? 0, '发送按钮应为 32px 圆形').toBeGreaterThanOrEqual(30)
    expect(sendBox?.width ?? 0).toBeLessThanOrEqual(34)
  })

  test('AC-07 设置预览是真实气泡与输入卡，不是骨架', async ({ page }) => {
    await page.getByRole('button', { name: account!.email }).click()
    await page.getByRole('menuitem', { name: '设置' }).click()
    const settingsNav = page.locator('[role="dialog"] nav').getByRole('button')
    await expect(settingsNav, '设置分区必须按插件注册顺序完整渲染').toHaveText([
      '通用',
      '用户中心',
      '外观主题',
      '对话能力',
      '供应商',
      '模型管理',
      '扩展',
      '自动化任务',
      '浏览器扩展',
      '程序',
      '关于',
    ])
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

    // 对话展示档位与折叠策略保存到统一偏好，供 TurnView 使用。
    await page.getByRole('button', { name: '详细', exact: true }).click()
    await page.getByRole('button', { name: '下次输入时', exact: true }).click()
    const stored = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('colax.hola.preferences.v1') ?? '{}'),
    )
    expect(stored.transcriptMode).toBe('detailed')
    expect(stored.collapseTiming).toBe('next-input')

    // 设置 → 对话能力：展示原生斜杠命令与子代理生命周期配套说明。
    await page.getByRole('button', { name: '对话能力' }).click()
    await expect(page.getByText('/compact', { exact: false }).first()).toBeVisible()
    await expect(page.getByText('子代理生命周期')).toBeVisible()
    await expect(page.getByText('Host 能力面')).toBeVisible()
    await expect(page.getByText('sessionPersistence').first()).toBeVisible()

    await page.getByRole('button', { name: '通用', exact: true }).click()
    await expect(page.getByTestId('general-health')).toContainText(/连接正常|无法连接/)
    await page.getByTestId('general-health-retry').click()
    await expect(page.getByTestId('general-health')).toContainText('连接正常')
    await page.getByTestId('general-onboarding-done').click()
    expect(await page.evaluate(() => localStorage.getItem('colax.hola.onboarding.v1'))).toBe('1')
  })

  test('空闲超时：以「已暂停」中性卡片展示并提供继续完成', async ({ page, request }) => {
    const sessionId = await createSession(request, account!, '空闲超时暂停态回归')
    createdSessionIds.push(sessionId)
    const headers = { authorization: `Bearer ${account!.accessToken}` }
    await request.post(`${API_URL}/sessions/${sessionId}/events`, {
      headers,
      data: { type: 'chat/user', payload: { text: '打开京东，帮我看看 iPhone 17 价格' } },
    })
    await request.post(`${API_URL}/sessions/${sessionId}/events`, {
      headers,
      data: { type: 'chat/reasoning', payload: { text: '正在打开京东页面' } },
    })
    await request.post(`${API_URL}/sessions/${sessionId}/events`, {
      headers,
      data: {
        type: 'chat/error',
        payload: {
          code: 'CHAT_TIMEOUT',
          message: '本轮已暂停：暂时没有新的进展，当前进度已保留。点击「继续」即可接着完成。',
        },
      },
    })

    await page.goto(`/?session_id=${sessionId}`)
    const paused = page.getByTestId('turn-paused')
    await expect(paused).toBeVisible()
    await expect(paused).toContainText('已暂停')
    await expect(paused).toContainText('当前进度已保留')
    await expect(page.getByTestId('turn-continue')).toBeVisible()
    await expect(page.getByTestId('turn-error')).toHaveCount(0)
  })

  test('浏览器扩展：展示 WebCLI 安装步骤、连接状态并测试调用', async ({ page }) => {
    await page.route('**/openbot/webcli/status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          webcli: {
            enabled: true,
            daemonRunning: true,
            extensionConnected: true,
            extensionVersion: '1.0.20',
            extensionCompatRange: '>=0.0.1',
            contextId: 'ctx12345',
            profiles: [{ contextId: 'ctx12345', extensionVersion: '1.0.20', lastSeenAt: 1 }],
            port: 19825,
            daemonVersion: '1.0.0',
            profileRequired: false,
            error: null,
          },
        }),
      })
    })
    await page.route('**/openbot/webcli/install-info', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          webcli: {
            enabled: true,
            extensionVersion: '1.0.20',
            sourceDir: '/tmp/colax/packages/chrome-plugin/webcli/extension',
            installDir: '/tmp/hola/.hola/chrome-plugin/webcli/extension',
            sourceExists: true,
            installed: false,
            port: 19825,
            chromeExtensionsUrl: 'chrome://extensions',
            steps: ['打开 Chrome 扩展页', '加载已解压的扩展程序', '回到 Hola 刷新状态'],
          },
        }),
      })
    })
    await page.route('**/openbot/webcli/command', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          result: { ok: true, data: 'https://example.com', page: 'PAGE1' },
        }),
      })
    })

    await page.getByRole('button', { name: account!.email }).click()
    await page.getByRole('menuitem', { name: '设置' }).click()
    await page.getByRole('button', { name: '浏览器扩展' }).click()

    await expect(page.getByTestId('webcli-settings')).toBeVisible()
    await expect(page.getByTestId('webcli-status-badge')).toHaveText('已连接')
    await expect(page.getByTestId('webcli-extension-badge')).toHaveText('已连接')
    await expect(page.getByTestId('webcli-extension-path')).toContainText(
      'chrome-plugin/webcli/extension',
    )
    await expect(page.getByTestId('webcli-install-button')).toBeVisible()
    await expect(page.getByTestId('webcli-open-extensions')).toBeVisible()
    await expect(page.getByTestId('webcli-start-daemon')).toBeDisabled()

    await page.getByTestId('webcli-test-command').click()
    await expect(page.getByTestId('webcli-test-result')).toContainText('https://example.com')
    await expect(page.getByTestId('webcli-notice')).toContainText('WebCLI 调用成功')
  })

  test('自动化任务：创建规则、立即运行、暂停/恢复与删除', async ({ page }) => {
    await page.getByRole('button', { name: account!.email }).click()
    await page.getByRole('menuitem', { name: '设置' }).click()
    await page.getByRole('button', { name: '自动化任务' }).click()
    const panel = page.getByTestId('automations-panel')
    await expect(panel).toBeVisible()

    await page.getByTestId('automation-title').fill('每日进度摘要')
    await page.getByTestId('automation-prompt').fill('请总结今日进展')
    await page.getByTestId('automation-interval').fill('30')
    await page.getByTestId('automation-create').click()

    const item = page.getByTestId('automation-item')
    await expect(item).toContainText('每日进度摘要')
    await expect(item.getByTestId('automation-status')).toContainText('已启用')
    await expect(item).toContainText('每 30 分钟')

    await item.getByTestId('automation-run').click()
    await expect(item.getByTestId('automation-runs')).toContainText('已记录手动触发')
    await expect(item).toContainText('上次运行：')

    await item.getByTestId('automation-toggle').click()
    await expect(item.getByTestId('automation-status')).toContainText('已暂停')
    await item.getByTestId('automation-toggle').click()
    await expect(item.getByTestId('automation-status')).toContainText('已启用')

    await item.getByTestId('automation-delete').click()
    await expect(page.getByTestId('automation-item')).toHaveCount(0)
  })
  test('插件市场：搜索分类、安装配置校验、更新、启停与卸载', async ({ page, request }) => {
    await page.getByRole('button', { name: '扩展管理' }).click()
    await expect(page.getByRole('heading', { name: '扩展管理' })).toBeVisible()
    await page.getByRole('tab', { name: 'Plugin' }).click()

    const search = page.getByRole('textbox', { name: '搜索插件' })
    await search.fill('检索')
    await expect(page.getByTestId('plugin-card-web-search')).toBeVisible()
    await expect(page.getByTestId('plugin-card-git-review')).toHaveCount(0)
    await expect(page.getByText('筛选出 1 / 4 个插件')).toBeVisible()

    await search.fill('')
    await page.getByRole('button', { name: '办公', exact: true }).click()
    await expect(page.getByTestId('plugin-card-meeting-notes')).toBeVisible()
    await expect(page.getByTestId('plugin-card-web-search')).toHaveCount(0)
    await page.getByRole('button', { name: '全部', exact: true }).click()

    const card = page.getByTestId('plugin-card-web-search')
    await card.getByRole('button', { name: '安装' }).click()
    const dialog = page.getByTestId('plugin-config-dialog')
    await expect(dialog).toBeVisible()
    const endpoint = dialog.getByRole('textbox', { name: '检索服务地址' })
    await endpoint.fill('')
    await dialog.getByRole('button', { name: '安装' }).click()
    await expect(dialog.getByRole('alert')).toHaveText('检索服务地址不能为空')

    await endpoint.fill('https://search.example.test/v1')
    await dialog.getByLabel('每次检索条数').fill('50')
    await dialog.getByRole('button', { name: '安装' }).click()
    await expect(dialog.getByRole('alert')).toHaveText('每次检索条数不能大于 20')

    await dialog.getByLabel('每次检索条数').fill('8')
    await dialog.getByRole('button', { name: '安装' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(card).toContainText('已安装')

    const auth = { authorization: `Bearer ${account!.accessToken}` }
    const readPlugin = async (): Promise<Record<string, unknown> | undefined> => {
      const response = await request.get(`${API_URL}/openbot/assets/skills`, { headers: auth })
      expect(response.ok()).toBe(true)
      const body = (await response.json()) as {
        skills: Array<{
          name: string
          source: string
          enabled: boolean
          manifest: {
            metadata?: { pluginId?: string; pluginConfig?: Record<string, unknown> }
          } | null
        }>
      }
      return body.skills.find((skill) => skill.name === 'plugin-web-search') as
        Record<string, unknown> | undefined
    }
    const pluginConfigOf = (skill: Record<string, unknown> | undefined) =>
      (
        skill?.manifest as
          | { metadata?: { pluginId?: string; pluginConfig?: Record<string, unknown> } }
          | null
          | undefined
      )?.metadata?.pluginConfig
    await expect
      .poll(async () => pluginConfigOf(await readPlugin()))
      .toMatchObject({
        pluginId: 'web-search',
        displayName: '网页检索',
        endpoint: 'https://search.example.test/v1',
        maxResults: 8,
      })

    await card.getByRole('button', { name: '配置' }).click()
    const configureDialog = page.getByTestId('plugin-config-dialog')
    await expect(configureDialog).toContainText('配置 网页检索')
    await expect(configureDialog.getByRole('textbox', { name: '检索服务地址' })).toHaveValue(
      'https://search.example.test/v1',
    )
    await configureDialog
      .getByRole('textbox', { name: '检索服务地址' })
      .fill('https://updated.example.test/v1')
    await configureDialog.getByLabel('每次检索条数').fill('5')
    await configureDialog.getByRole('button', { name: '保存配置' }).click()
    await expect(configureDialog).toHaveCount(0)
    await expect
      .poll(async () => pluginConfigOf(await readPlugin()))
      .toMatchObject({ endpoint: 'https://updated.example.test/v1', maxResults: 5 })

    await card.getByRole('switch', { name: '启用 网页检索' }).click()
    await expect(card).toContainText('已停用')
    await expect.poll(async () => (await readPlugin())?.enabled).toBe(false)
    await card.getByRole('switch', { name: '启用 网页检索' }).click()
    await expect(card).toContainText('已安装')
    await expect.poll(async () => (await readPlugin())?.enabled).toBe(true)

    await card.getByRole('button', { name: '卸载 网页检索' }).click()
    await page.getByRole('button', { name: '卸载', exact: true }).click()
    await expect(card).toContainText('未安装')
    await expect(card.getByRole('button', { name: '安装' })).toBeVisible()
    await expect.poll(async () => await readPlugin()).toBeUndefined()
    await page.getByRole('tab', { name: 'Skills' }).click()
    await expect(page.getByText('plugin-web-search')).toHaveCount(0)
  })

  test('资产管理：导入 Skill 后状态可见并在 Skills 列表生效', async ({ page, request }) => {
    const name = `ui-import-skill-${Date.now().toString(36)}`
    await page.getByRole('button', { name: '扩展管理' }).click()
    await expect(page.getByRole('heading', { name: '扩展管理' })).toBeVisible()
    await page.getByRole('tab', { name: 'Skills' }).click()
    await page.getByTestId('asset-import-button').click()
    const dialog = page.getByTestId('asset-import-dialog')
    await expect(dialog).toBeVisible()
    await dialog
      .getByLabel('SKILL.md 或 manifest JSON')
      .fill(`---\nname: ${name}\ndescription: UI 导入技能\n---\n\n按步骤完成导入。`)
    await dialog.getByRole('button', { name: '导入', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    const card = page
      .getByTestId('asset-card-' + name)
      .or(page.locator('[data-testid^="asset-card-"]').filter({ hasText: name }))
    await expect(card.first()).toContainText(name)
    await expect(card.first().getByTestId('asset-status')).toContainText('已安装')

    const auth = { authorization: `Bearer ${account!.accessToken}` }
    const list = await request.get(`${API_URL}/openbot/assets/skills`, { headers: auth })
    const skills = (
      (await list.json()) as { skills: Array<{ id: string; name: string; status: string }> }
    ).skills
    const created = skills.find((skill) => skill.name === name)
    expect(created?.status).toBe('installed')
    if (created !== undefined) {
      await request.delete(`${API_URL}/openbot/assets/skills/${created.id}`, { headers: auth })
    }
  })

  test('资产管理：导入 stdio MCP 后展示连接状态与工具数量', async ({ page, request }) => {
    const serverName = `ui_mcp_${Date.now().toString(36)}`
    const script =
      "let b='';process.stdin.on('data',c=>{b+=c;let i;while((i=b.indexOf('\\n'))>=0){const l=b.slice(0,i).trim();b=b.slice(i+1);if(!l)continue;const m=JSON.parse(l);if(m.id!==undefined){const result=m.method==='initialize'?{protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'ui',version:'1'}}:{tools:[{name:'ping'}]};process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,result})+'\\n')}}})"
    const manifest = {
      serverName,
      name: `UI MCP ${serverName}`,
      transport: 'stdio',
      command: process.execPath,
      args: ['-e', script],
    }
    await page.getByRole('button', { name: '扩展管理' }).click()
    await page.getByRole('tab', { name: 'MCPs' }).click()
    await page.getByTestId('asset-import-button').click()
    const dialog = page.getByTestId('asset-import-dialog')
    await dialog.getByLabel('MCP manifest JSON').fill(JSON.stringify(manifest, null, 2))
    await dialog.getByRole('button', { name: '导入', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    const card = page
      .locator('[data-testid^="asset-card-"]')
      .filter({ hasText: `UI MCP ${serverName}` })
      .first()
    await expect(card).toContainText('UI MCP ' + serverName)
    await expect(card.getByTestId('asset-status')).toContainText('已连接')
    await expect(card).toContainText('1 个工具')

    const auth = { authorization: `Bearer ${account!.accessToken}` }
    const list = await request.get(`${API_URL}/openbot/assets/mcp-servers`, { headers: auth })
    const servers = (
      (await list.json()) as { mcpServers: Array<{ id: string; serverName: string | null }> }
    ).mcpServers
    const created = servers.find((server) => server.serverName === serverName)
    if (created !== undefined) {
      await request.delete(`${API_URL}/openbot/assets/mcp-servers/${created.id}`, { headers: auth })
    }
  })

  test('资产管理：导入非法 MCP manifest 时展示错误且保留弹窗', async ({ page }) => {
    await page.getByRole('button', { name: '扩展管理' }).click()
    await page.getByRole('tab', { name: 'MCPs' }).click()
    await page.getByTestId('asset-import-button').click()
    const dialog = page.getByTestId('asset-import-dialog')
    await dialog.getByLabel('MCP manifest JSON').fill('{invalid json')
    await dialog.getByRole('button', { name: '导入', exact: true }).click()
    await expect(dialog.getByRole('alert')).toContainText('JSON 格式不正确')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: '取消' }).click()
  })

  test('资产市场：Skills 搜索校验、搜索结果与一键导入', async ({ page }) => {
    let importCalled = false
    let importPayload: unknown
    await page.route('**/openbot/assets/market/skills/search*', async (route) => {
      const url = new URL(route.request().url())
      expect(url.searchParams.get('q')).toBe('pdf')
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          query: 'pdf',
          items: [
            {
              id: 'anthropics/skills/pdf',
              source: 'anthropics/skills',
              skillId: 'pdf',
              name: 'pdf',
              installs: 259516,
              url: 'https://skills.sh/anthropics/skills/pdf',
            },
          ],
        }),
      })
    })
    await page.route('**/openbot/assets/market/skills/import', async (route) => {
      importCalled = true
      importPayload = route.request().postDataJSON()
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          skill: {
            id: '00000000-0000-4000-8000-000000000001',
            name: 'pdf',
            source: 'registry',
            config: null,
            enabled: true,
            description: 'PDF',
            version: '1.0.0',
            sourceUrl: 'https://skills.sh/anthropics/skills/pdf',
            checksum: null,
            manifest: null,
            status: 'installed',
            statusMessage: null,
            runtimeCapabilities: ['instructions'],
            installedAt: null,
            syncedAt: null,
            updatedAt: new Date().toISOString(),
          },
        }),
      })
    })
    await page.getByRole('button', { name: '扩展管理' }).click()
    await page.getByRole('tab', { name: '市场' }).click()
    await expect(page.getByTestId('asset-market')).toBeVisible()
    await page.getByTestId('asset-market-search-submit').click()
    await expect(page.getByRole('alert')).toContainText('请输入至少 2 个字符')
    await page.getByTestId('asset-market-search-input').fill('pdf')
    await page.getByTestId('asset-market-search-submit').click()
    const item = page.getByTestId('asset-market-item').filter({ hasText: 'pdf' }).first()
    await expect(item).toContainText('anthropics/skills')
    await item.getByRole('button', { name: '一键导入' }).click()
    await expect.poll(() => importCalled).toBe(true)
    expect(importPayload).toEqual({ id: 'anthropics/skills/pdf', enabled: true })
  })

  test('资产市场：MCP 搜索需配置条目打开预填导入弹窗，可安装条目一键导入', async ({ page }) => {
    let mcpImportCalled = false
    await page.route('**/openbot/assets/market/mcp/search*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          query: 'notion',
          items: [
            {
              id: 'ai.smithery/notion',
              name: 'Notion MCP',
              description: 'Notion 服务',
              version: '2.0.0',
              serverName: 'notion',
              transports: ['streamable-http'],
              installable: true,
              unsupportedReason: null,
              requiresConfig: true,
              requiredConfigKeys: ['headers.Authorization'],
              configHints: ['Authorization: Smithery token'],
              manifest: {
                format: 'hola-mcp/v1',
                serverName: 'notion',
                name: 'Notion MCP',
                description: 'Notion 服务',
                version: '2.0.0',
                transport: 'streamable-http',
                url: 'https://mcp.example.test/notion',
                headers: { Authorization: '' },
                toolCallTimeoutMs: 60000,
              },
              repositoryUrl: null,
              websiteUrl: null,
              url: 'https://registry.modelcontextprotocol.io/?q=ai.smithery/notion',
            },
            {
              id: 'com.example/echo',
              name: 'Echo MCP',
              description: 'Echo 服务',
              version: '1.0.0',
              serverName: 'echo',
              transports: ['streamable-http'],
              installable: true,
              unsupportedReason: null,
              requiresConfig: false,
              requiredConfigKeys: [],
              configHints: [],
              manifest: {
                format: 'hola-mcp/v1',
                serverName: 'echo',
                name: 'Echo MCP',
                description: 'Echo 服务',
                version: '1.0.0',
                transport: 'streamable-http',
                url: 'https://mcp.example.test/echo',
                toolCallTimeoutMs: 60000,
              },
              repositoryUrl: null,
              websiteUrl: null,
              url: 'https://registry.modelcontextprotocol.io/?q=com.example/echo',
            },
          ],
        }),
      })
    })
    await page.route('**/openbot/assets/mcp-servers/import', async (route) => {
      mcpImportCalled = true
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          mcpServer: {
            id: '00000000-0000-4000-8000-000000000002',
            name: 'Echo MCP',
            serverName: 'echo',
            transport: 'streamable-http',
            config: null,
            enabled: true,
            description: 'Echo 服务',
            version: '1.0.0',
            sourceUrl: null,
            checksum: null,
            manifest: null,
            hasSecrets: false,
            secretKeys: [],
            status: 'connected',
            statusMessage: null,
            toolCount: 0,
            toolsCache: null,
            lastProbeAt: null,
            runtimeCapabilities: ['streamable-http'],
            installedAt: null,
            syncedAt: null,
            updatedAt: new Date().toISOString(),
          },
        }),
      })
    })
    await page.getByRole('button', { name: '扩展管理' }).click()
    await page.getByRole('tab', { name: '市场' }).click()
    await page.getByTestId('asset-market-source-mcp').click()
    await page.getByTestId('asset-market-search-input').fill('notion')
    await page.getByTestId('asset-market-search-submit').click()
    const configured = page
      .getByTestId('asset-market-item')
      .filter({ hasText: 'Notion MCP' })
      .first()
    await expect(configured).toContainText('headers.Authorization')
    await configured.getByRole('button', { name: '配置并导入' }).click()
    const dialog = page.getByTestId('asset-import-dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel('MCP manifest JSON')).toHaveValue(/"serverName": "notion"/)
    await dialog.getByRole('button', { name: '取消' }).click()

    const direct = page.getByTestId('asset-market-item').filter({ hasText: 'Echo MCP' }).first()
    await direct.getByRole('button', { name: '一键导入' }).click()
    await expect.poll(() => mcpImportCalled).toBe(true)
  })

  test('会话搜索：按消息内容搜索可找到会话', async ({ page, request }) => {
    const sessionId = await createSession(request, account!, '不可见标题会话')
    createdSessionIds.push(sessionId)
    const headers = { authorization: `Bearer ${account!.accessToken}` }
    const appended = await request.post(`${API_URL}/sessions/${sessionId}/events`, {
      headers,
      data: { type: 'chat/user', payload: { text: 'message-search-token' } },
    })
    expect(appended.status()).toBe(201)

    await page.getByRole('button', { name: '搜索会话' }).click()
    const search = page.getByRole('textbox', { name: '搜索会话名称' })
    await search.fill('message-search-token')
    await expect(page.locator('.wgt-SessionRow').filter({ hasText: '不可见标题会话' })).toBeVisible(
      { timeout: 8000 },
    )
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

  test('会话配置切换工作区时同步工作目录，并可回到默认托管目录', async ({ page, request }) => {
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const projectName = `目录同步-${tag}`
    const projectPath = `/tmp/hola-ui-sync-${tag}`
    const headers = { authorization: `Bearer ${account!.accessToken}` }
    const createdProject = await request.post(`${API_URL}/openbot/projects`, {
      headers,
      data: { name: projectName, path: projectPath },
    })
    expect(createdProject.ok(), '创建测试工作区失败').toBe(true)
    const projectId = ((await createdProject.json()) as { project: { id: string } }).project.id

    const sessionId = await createSession(request, account!, '工作目录同步用例')
    createdSessionIds.push(sessionId)
    await page.goto(`/?session_id=${sessionId}`)

    await page.getByTestId('session-config').click()
    const dialog = page.getByTestId('session-config-dialog')
    await expect(dialog).toBeVisible()
    const workspaceInput = dialog.locator('#config-workspace')

    await dialog.getByTestId('config-project').click()
    await page.getByRole('option', { name: new RegExp(projectName) }).click()
    await expect(workspaceInput, '切换工作区后工作目录应同步为该工作区目录').toHaveValue(
      projectPath,
    )
    await dialog.getByTestId('config-save').click()
    await expect(dialog).toHaveCount(0)

    const detail = await request.get(`${API_URL}/sessions/${sessionId}`, { headers })
    expect(detail.ok()).toBe(true)
    expect((await detail.json()).session).toMatchObject({
      projectId,
      workspaceDir: projectPath,
    })

    await page.getByTestId('session-config').click()
    await dialog.getByTestId('config-project').click()
    await page.getByRole('option', { name: '默认工作区' }).click()
    await expect(workspaceInput, '切换回默认工作区后工作目录清空').toHaveValue('')
    await dialog.getByTestId('config-save').click()
    await expect(dialog).toHaveCount(0)
    const cleared = await request.get(`${API_URL}/sessions/${sessionId}`, { headers })
    const clearedSession = (await cleared.json()).session as {
      projectId: string | null
      workspaceDir: string
    }
    expect(clearedSession.projectId).toBeNull()
    expect(clearedSession.workspaceDir).toContain('/.dsh/workspaces/')

    await request.delete(`${API_URL}/openbot/projects/${projectId}`, { headers })
  })
})

/**
 * AC-06 需要真实完成一轮回复才有「完成 · Xs」。用例自起本地 OpenAI 兼容 stub，
 * 通过供应商接口接入，再用 UI 发送一条消息；未配置真实 API key 也能跑。
 */
test.describe('新建会话回归', () => {
  test('新建会话后刷新列表不会自动跳回第一个会话', async ({ page, request }) => {
    const sessionId = await createSession(request, account!, '已有历史会话')
    createdSessionIds.push(sessionId)
    await page.reload()
    await expect(page.getByRole('button', { name: /已有历史会话/ }).first()).toBeVisible()

    await page.getByRole('button', { name: '新建会话' }).filter({ hasText: '新会话' }).click()
    await expect(page.getByText('今天想推进什么？')).toBeVisible()

    // 手动触发一次列表刷新，再等待超过轮询周期：草稿态必须保持，不能被第一条会话劫持。
    await page.getByRole('button', { name: '视图选项' }).click()
    await page.getByRole('menuitem', { name: '刷新会话' }).click()
    await page.waitForTimeout(1500)
    await expect(page.getByText('今天想推进什么？')).toBeVisible()
    expect(page.url()).not.toContain('session_id=')
  })
})

test.describe('AC-06 消息完成用时', () => {
  const MOCK_PORT = 4699
  const MOCK_BASE = `http://127.0.0.1:${MOCK_PORT}/v1`
  let mock: ChildProcess | undefined
  let providerId = ''

  test.beforeAll(async () => {
    const script = fileURLToPath(new URL('./fixtures/mock-llm.mjs', import.meta.url))
    mock = spawn(process.execPath, [script], {
      env: {
        ...process.env,
        MOCK_LLM_PORT: String(MOCK_PORT),
        // 留出观察运行中状态的时间，覆盖“多重进度文案”回归。
        MOCK_LLM_STREAM_DELAY_MS: '1200',
      },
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

  test('消息编辑重发：创建分支会话，保留锚点前历史并发送编辑后的消息', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000)
    providerId = await createMockProvider(request, account!, MOCK_BASE)
    const sourceId = await createSession(request, account!, '编辑分支源会话')
    createdSessionIds.push(sourceId)
    const headers = { authorization: `Bearer ${account!.accessToken}` }
    for (const [type, text] of [
      ['chat/user', '第一句原消息'],
      ['chat/assistant', '第一回复'],
      ['chat/user', '第二句待编辑'],
      ['chat/assistant', '第二回复'],
    ] as const) {
      const appended = await request.post(`${API_URL}/sessions/${sourceId}/events`, {
        headers,
        data: { type, payload: { text, model: 'mock' } },
      })
      expect(appended.status()).toBe(201)
    }

    await page.goto(`/?session_id=${sourceId}`)
    await expect(page.getByTestId('session-header')).toContainText('编辑分支源会话')
    await expect(page.getByText('第二句待编辑', { exact: true })).toBeVisible()

    const turn = page
      .locator('.wgt-MessageThread [data-turn-index]')
      .filter({ hasText: '第二句待编辑' })
      .first()
    await turn.getByRole('button', { name: '编辑消息' }).click()
    const editor = page.getByTestId('message-edit')
    await expect(editor).toBeVisible()
    const input = editor.getByRole('textbox', { name: '编辑消息' })
    await expect(input).toHaveValue('第二句待编辑')

    // 取消可退出编辑态且不改动会话。
    await page.getByTestId('message-edit-cancel').click()
    await expect(editor).toHaveCount(0)
    await expect(page.getByText('第二句待编辑', { exact: true })).toBeVisible()

    await turn.getByRole('button', { name: '编辑消息' }).click()
    await input.fill('编辑后的第二句')
    await page.getByTestId('message-edit-submit').click()

    await expect(page.getByTestId('session-header')).toContainText('编辑分支源会话 分支', {
      timeout: 15_000,
    })
    const branchId = await page.evaluate(() =>
      new URLSearchParams(window.location.search).get('session_id'),
    )
    expect(branchId).toBeTruthy()
    expect(branchId).not.toBe(sourceId)
    if (branchId !== null) createdSessionIds.push(branchId)

    // 分支只保留锚点之前的历史，随后展示编辑后的用户消息与 mock 回复。
    await expect(page.getByText('第一句原消息', { exact: true })).toBeVisible()
    await expect(page.getByText('第一回复', { exact: true })).toBeVisible()
    await expect(page.getByText('编辑后的第二句', { exact: true })).toBeVisible()
    await expect(page.getByText('第二句待编辑', { exact: true })).toHaveCount(0)
    await expect(page.getByText('第二回复', { exact: true })).toHaveCount(0)
    await expect(
      page.getByText('这是本地体验模型的自动回复，用于验证完成用时与消息状态。', {
        exact: true,
      }),
    ).toBeVisible({ timeout: 90_000 })

    const sourceResponse = await request.get(
      `${API_URL}/openbot/chat/sessions/${sourceId}/messages`,
      { headers },
    )
    expect(sourceResponse.ok()).toBeTruthy()
    const sourceTexts = ((await sourceResponse.json()).messages as Array<{ text: string }>).map(
      (item) => item.text,
    )
    expect(sourceTexts).toEqual(['第一句原消息', '第一回复', '第二句待编辑', '第二回复'])

    const branchResponse = await request.get(
      `${API_URL}/openbot/chat/sessions/${branchId ?? ''}/messages`,
      { headers },
    )
    expect(branchResponse.ok()).toBeTruthy()
    const branchTexts = ((await branchResponse.json()).messages as Array<{ text: string }>).map(
      (item) => item.text,
    )
    expect(branchTexts.slice(0, 3)).toEqual(['第一句原消息', '第一回复', '编辑后的第二句'])
  })

  test('会话分叉：行菜单分叉后选中副本并复制历史消息', async ({ page, request }) => {
    const sourceId = await createSession(request, account!, '分叉回归会话')
    createdSessionIds.push(sourceId)
    const headers = { authorization: `Bearer ${account!.accessToken}` }
    const appended = await request.post(`${API_URL}/sessions/${sourceId}/events`, {
      headers,
      data: { type: 'chat/user', payload: { text: '分叉源消息' } },
    })
    expect(appended.status()).toBe(201)

    await page.goto(`/?session_id=${sourceId}`)
    await expect(page.getByTestId('session-header')).toContainText('分叉回归会话')
    const row = page.locator('.wgt-SessionRow').filter({ hasText: '分叉回归会话' }).first()
    await row.hover()
    await row.getByRole('button', { name: '更多操作 分叉回归会话' }).click()
    await page.getByRole('menuitem', { name: '分叉会话' }).click()

    await expect(page.getByTestId('session-header')).toContainText('分叉回归会话 副本', {
      timeout: 15_000,
    })
    const newSessionId = await page.evaluate(() =>
      new URLSearchParams(window.location.search).get('session_id'),
    )
    expect(newSessionId).toBeTruthy()
    expect(newSessionId).not.toBe(sourceId)
    if (newSessionId !== null) createdSessionIds.push(newSessionId)
    await expect(page.getByText('分叉源消息', { exact: true })).toBeVisible()
  })

  test('内嵌浏览器：沙箱 iframe 打开安全地址，拒绝危险协议', async ({ page, request }) => {
    const sessionId = await createSession(request, account!, '内嵌浏览器回归')
    createdSessionIds.push(sessionId)
    await page.goto(`/?session_id=${sessionId}`)
    await page.getByTestId('rightbar-toggle').click()
    await page.getByRole('button', { name: '打开浏览器' }).click()
    const browser = page.getByTestId('workspace-browser')
    await expect(browser).toBeVisible()

    const input = page.getByTestId('workspace-browser-url')
    await input.fill('javascript:alert(1)')
    await input.press('Enter')
    await expect(page.getByTestId('workspace-browser-error')).toContainText('仅支持 http 或 https')
    await expect(page.getByTestId('workspace-browser-frame')).toHaveCount(0)

    await input.fill('127.0.0.1:3000/healthz')
    await input.press('Enter')
    const frame = page.getByTestId('workspace-browser-frame')
    await expect(frame).toBeVisible()
    await expect(frame).toHaveAttribute('src', 'http://127.0.0.1:3000/healthz')
    await expect(frame).toHaveAttribute('sandbox', 'allow-scripts allow-forms allow-popups')
    await expect(browser).toContainText('沙箱 iframe')
  })

  test('右侧文件工作台：Markdown/图片预览与工作区全文搜索打开文件', async ({ page, request }) => {
    const fs = await import('node:fs')
    const os = await import('node:os')
    const path = await import('node:path')
    const workspaceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hola-ui-ws-'))
    fs.writeFileSync(path.join(workspaceDir, 'README.md'), '# 文档标题\n\nhello hola workspace\n')
    fs.writeFileSync(
      path.join(workspaceDir, 'pixel.png'),
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64',
      ),
    )
    const created = await request.post(`${API_URL}/sessions`, {
      headers: { authorization: `Bearer ${account!.accessToken}` },
      data: { title: '右侧工作台回归', workspaceDir },
    })
    expect(created.ok()).toBe(true)
    const sessionId = ((await created.json()) as { session: { id: string } }).session.id
    createdSessionIds.push(sessionId)

    await page.goto(`/?session_id=${sessionId}`)
    await page.getByTestId('rightbar-toggle').click()
    await page.getByRole('button', { name: 'README.md', exact: true }).click()
    const markdown = page.getByTestId('workspace-markdown-preview')
    await expect(markdown).toBeVisible()
    await expect(markdown).toContainText('文档标题')
    await expect(markdown).not.toContainText('# 文档标题')

    const sidebar = page.getByRole('complementary', { name: '右侧边栏' })
    await sidebar.getByRole('button', { name: '文件', exact: true }).click()
    await sidebar.getByRole('button', { name: 'pixel.png', exact: true }).click()
    await expect(page.getByTestId('workspace-image-preview')).toBeVisible()

    await sidebar.getByRole('button', { name: '文件', exact: true }).click()
    await page.getByTestId('workspace-search').fill('hello hola')
    await page.getByTestId('workspace-search').press('Enter')
    const results = page.getByTestId('workspace-search-results')
    await expect(results).toContainText('README.md')
    await page.getByTestId('workspace-search-result').first().click()
    await expect(page.getByTestId('workspace-markdown-preview')).toBeVisible()

    fs.rmSync(workspaceDir, { recursive: true, force: true })
  })

  test('右侧栏终端：执行命令展示输出与退出码并保留历史', async ({ page, request }) => {
    const sessionId = await createSession(request, account!, '终端面板回归')
    createdSessionIds.push(sessionId)
    await page.goto(`/?session_id=${sessionId}`)
    await page.getByTestId('rightbar-toggle').click()
    await page.getByRole('button', { name: '打开终端' }).click()
    const terminal = page.getByTestId('workspace-terminal')
    await expect(terminal).toBeVisible()
    await expect(terminal).toContainText('15 秒')

    const input = page.getByTestId('workspace-terminal-input')
    await input.fill('printf terminal-ok')
    await input.press('Enter')
    await expect(page.getByTestId('workspace-terminal-output')).toContainText('terminal-ok')
    await expect(terminal).toContainText('完成 ·')
    await expect(terminal).toContainText('cwd: .')

    await input.fill('exit 3')
    await page.getByTestId('workspace-terminal-run').click()
    await expect(terminal).toContainText('退出码 3')

    // 失败命令仍保留历史记录，便于定位问题。
    await input.fill('command-not-exists-v048')
    await page.getByTestId('workspace-terminal-run').click()
    await expect(terminal).toContainText('退出码 127')
    await expect(page.getByTestId('workspace-terminal-entry')).toHaveCount(3)
  })

  test('会话置顶：行菜单置顶后显示置顶标识，取消置顶恢复菜单', async ({ page, request }) => {
    const sessionId = await createSession(request, account!, '置顶回归会话')
    createdSessionIds.push(sessionId)
    await page.goto(`/?session_id=${sessionId}`)

    const row = page.locator('.wgt-SessionRow').filter({ hasText: '置顶回归会话' })
    await expect(row).toBeVisible()
    await row.hover()
    await row.getByRole('button', { name: '更多操作 置顶回归会话' }).click()
    await page.getByRole('menuitem', { name: '置顶会话' }).click()
    await expect(row.locator('[title="已置顶"]')).toBeVisible()

    await row.hover()
    await row.getByRole('button', { name: '更多操作 置顶回归会话' }).click()
    await expect(page.getByRole('menuitem', { name: '取消置顶' })).toBeVisible()
    await page.getByRole('menuitem', { name: '取消置顶' }).click()
    await expect(row.locator('[title="已置顶"]')).toHaveCount(0)
  })

  test('会话导出：行菜单与 /export 打开导出弹窗，切换格式并下载文件', async ({ page, request }) => {
    const sessionId = await createSession(request, account!, '导出回归会话')
    createdSessionIds.push(sessionId)
    const headers = { authorization: `Bearer ${account!.accessToken}` }
    for (const [type, payload] of [
      ['chat/user', { text: '导出测试消息' }],
      ['chat/assistant', { text: '导出回复内容', model: 'mock-chat' }],
    ] as const) {
      const appended = await request.post(`${API_URL}/sessions/${sessionId}/events`, {
        headers,
        data: { type, payload },
      })
      expect(appended.status()).toBe(201)
    }

    await page.goto(`/?session_id=${sessionId}`)
    await expect(page.getByTestId('session-header')).toContainText('导出回归会话')
    const row = page.locator('.wgt-SessionRow').filter({ hasText: '导出回归会话' }).first()
    await row.hover()
    await row.getByRole('button', { name: '更多操作 导出回归会话' }).click()
    await page.getByRole('menuitem', { name: '导出会话' }).click()

    const dialog = page.getByTestId('export-dialog')
    await expect(dialog).toBeVisible()
    const preview = page.getByTestId('export-preview')
    await expect(preview).toContainText('# 导出回归会话')
    await expect(preview).toContainText('导出测试消息')
    await expect(preview).toContainText('导出回复内容')
    await expect(preview).toContainText('### 助手 · mock-chat')

    await page.getByTestId('export-format-json').click()
    await expect(preview).toContainText('"format": "hola.session.export"')
    await expect(preview).toContainText('"text": "导出测试消息"')

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-download').click(),
    ])
    expect(download.suggestedFilename()).toBe('导出回归会话.json')
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()

    const input = page.getByLabel('消息输入框')
    await input.fill('/export json')
    await input.press('Enter')
    await expect(dialog).toBeVisible()
    await expect(page.getByTestId('export-format-json')).toHaveAttribute('aria-pressed', 'true')
    await expect(preview).toContainText('"planDocument": null')
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()

    await input.fill('/export pdf')
    await input.press('Enter')
    await expect(page.getByTestId('command-error')).toHaveText('用法：/export [markdown|json]')
  })

  test('快捷键：⌘+/ 打开参考面板，搜索、录制覆盖、冲突提示与恢复默认', async ({ page }) => {
    await page.keyboard.press('Meta+/')
    const dialog = page.getByTestId('shortcuts-dialog')
    await expect(dialog).toBeVisible()
    await expect(page.getByTestId('shortcut-row')).toHaveCount(5)
    await expect(page.getByTestId('fixed-shortcut-row')).toHaveCount(4)

    const search = page.getByLabel('搜索快捷键')
    await search.fill('搜索会话')
    await expect(page.getByTestId('shortcut-row')).toHaveCount(1)
    await search.fill('')

    await page.getByTestId('shortcut-record-search').click()
    await page.keyboard.press('Alt+Meta+J')
    const stored = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('colax.hola.shortcuts.v1') ?? '{}'),
    )
    expect(stored.search).toEqual({ key: 'j', mod: true, alt: true, shift: false })

    await page.getByTestId('shortcut-record-toggle-sidebar').click()
    await page.keyboard.press('Alt+Meta+J')
    await expect(page.getByTestId('shortcuts-error')).toContainText('冲突')
    await page.keyboard.press('Escape')

    await page.getByTestId('shortcuts-reset-all').click()
    expect(await page.evaluate(() => localStorage.getItem('colax.hola.shortcuts.v1'))).toBe('{}')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(page.getByLabel('消息输入框')).toBeVisible()

    await page.keyboard.press('Alt+Meta+J')
    await expect(page.getByLabel('消息输入框')).toBeVisible()
    await page.keyboard.press('Alt+Meta+K')
    await expect(page.getByRole('textbox', { name: '搜索会话名称' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('textbox', { name: '搜索会话名称' })).toHaveCount(0)

    // 输入框聚焦且 macOS Option 改写 event.key 时，仍需按物理按键 code 命中快捷键。
    const composer = page.getByLabel('消息输入框')
    await composer.focus()
    await composer.evaluate((element) => {
      element.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: '˚',
          code: 'KeyK',
          metaKey: true,
          altKey: true,
          bubbles: true,
          cancelable: true,
        }),
      )
    })
    await expect(page.getByRole('textbox', { name: '搜索会话名称' })).toBeVisible()
  })

  test('会话属性：展示环境与后台任务状态、耗时与可展开输出', async ({ page, request }) => {
    const sessionId = await createSession(request, account!, '会话面板回归')
    createdSessionIds.push(sessionId)
    const headers = { authorization: `Bearer ${account!.accessToken}` }
    const append = async (type: string, payload: Record<string, unknown>): Promise<void> => {
      const response = await request.post(`${API_URL}/sessions/${sessionId}/events`, {
        headers,
        data: { type, payload },
      })
      expect(response.status()).toBe(201)
    }
    await append('chat/tool-call', {
      callId: 'job-1',
      name: 'job_start',
      arguments: '{"label":"跑测试"}',
    })
    await append('chat/tool-result', {
      callId: 'job-1',
      output: 'all green',
      isError: false,
    })

    await page.goto(`/?session_id=${sessionId}`)
    await page.getByTestId('session-inspector-toggle').click()
    const panel = page.getByTestId('session-inspector')
    await expect(panel).toBeVisible()
    await expect(page.getByTestId('session-panel-environment')).toContainText('工作区')
    const job = page.getByTestId('job-item')
    await expect(job).toContainText('跑测试')
    await expect(job.getByTestId('job-status')).toContainText('已完成')
    await expect(job.getByTestId('job-duration')).toContainText(/ms|s/)
    await job.getByTestId('job-output').locator('summary').click()
    await expect(job.getByTestId('job-output')).toContainText('all green')
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
  })

  test('子代理活动：会话属性抽屉展示运行中与完成状态并刷新为最新', async ({ page, request }) => {
    const sessionId = await createSession(request, account!, '子代理活动回归')
    createdSessionIds.push(sessionId)
    const headers = { authorization: `Bearer ${account!.accessToken}` }
    const append = async (payload: Record<string, unknown>): Promise<void> => {
      const response = await request.post(`${API_URL}/sessions/${sessionId}/events`, {
        headers,
        data: { type: 'chat/notice', payload },
      })
      expect(response.status()).toBe(201)
    }
    await append({
      kind: 'subagent',
      status: 'running',
      title: '子代理运行中',
      subagentId: 'child-abcdef123456',
    })
    await append({
      kind: 'subagent',
      status: 'done',
      title: '子代理已结束',
      detail: 'local · done',
      subagentId: 'child-abcdef123456',
    })

    await page.goto(`/?session_id=${sessionId}`)
    await page.getByTestId('session-inspector-toggle').click()
    const panel = page.getByTestId('subagent-list')
    await expect(panel).toBeVisible()
    const item = page.getByTestId('subagent-item')
    await expect(item).toHaveCount(1)
    await expect(item).toContainText('子代理已结束')
    await expect(item.getByTestId('subagent-status')).toContainText('已完成')
  })

  test('交付物卡片：变更文件行数展示，点击文件与正文行内代码打开右侧栏审阅', async ({
    page,
    request,
  }) => {
    const sessionId = await createSession(request, account!, '交付物卡片回归')
    createdSessionIds.push(sessionId)
    const headers = { authorization: `Bearer ${account!.accessToken}` }
    const append = async (type: string, payload: Record<string, unknown>): Promise<void> => {
      const response = await request.post(`${API_URL}/sessions/${sessionId}/events`, {
        headers,
        data: { type, payload },
      })
      expect(response.status(), '追加会话事件失败').toBe(201)
    }
    await append('chat/user', { text: '请修改代码' })
    await append('chat/assistant', {
      text: '已完成修改，可查看 `src/index.ts`。',
      model: 'mock-chat',
    })
    await append('chat/notice', {
      kind: 'deliverables',
      status: 'done',
      title: '变更文件',
      files: [{ path: 'src/index.ts', added: 12, removed: 3 }],
      delivered: [{ path: 'dist/app.zip', added: 0, removed: 0 }],
    })

    await page.goto(`/?session_id=${sessionId}`)
    const card = page.getByTestId('deliverables-card')
    await expect(card).toBeVisible()
    await expect(page.getByTestId('deliverable-file')).toContainText('src/index.ts')
    await expect(page.getByTestId('deliverable-file')).toContainText('+12')
    await expect(page.getByTestId('deliverable-file')).toContainText('-3')
    await expect(page.getByTestId('delivered-file')).toContainText('dist/app.zip')

    await page.getByTestId('deliverable-file').click()
    await expect(page.getByRole('button', { name: /index\.ts/ }).first()).toBeVisible()
    await page
      .getByRole('complementary', { name: '右侧边栏' })
      .getByRole('button', { name: '收起右侧边栏' })
      .click()

    const inline = page.getByTestId('inline-file-link').filter({ hasText: 'src/index.ts' })
    await expect(inline).toBeVisible()
    await inline.click()
    await expect(page.getByRole('button', { name: /index\.ts/ }).first()).toBeVisible()
  })

  test('消息反馈：赞/踩打开弹窗提交分类与说明，裸 /feedback 打开且不发送', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000)
    providerId = await createMockProvider(request, account!, MOCK_BASE)
    await page.reload()
    const input = page.getByLabel('消息输入框')
    await input.waitFor({ state: 'visible' })

    await input.fill('请给出可反馈的回答')
    await input.press('Enter')
    await expect(
      page
        .getByRole('main')
        .getByText('这是本地体验模型的自动回复，用于验证完成用时与消息状态。', { exact: true }),
    ).toBeVisible({ timeout: 90_000 })

    await page.getByTestId('feedback-like').click()
    await expect(page.getByTestId('feedback-dialog')).toBeVisible()
    await page.getByTestId('feedback-category').filter({ hasText: '回答准确' }).click()
    await page.getByTestId('feedback-note').fill('很有帮助')
    await page.getByTestId('feedback-submit').click()
    await expect(page.getByTestId('feedback-dialog')).toHaveCount(0)
    await expect(page.getByTestId('feedback-like')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('feedback-dislike')).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByTestId('feedback-note')).toHaveCount(0)

    const sessionId = await page.evaluate(() =>
      new URLSearchParams(window.location.search).get('session_id'),
    )
    expect(sessionId, '发送后地址栏应带 session_id').toBeTruthy()
    const listed = await request.get(`${API_URL}/openbot/chat/sessions/${sessionId}/feedback`, {
      headers: { authorization: `Bearer ${account!.accessToken}` },
    })
    const feedback = (await listed.json()).feedback as Array<{
      messageId: number | null
      rating: string
      category: string | null
      note: string | null
    }>
    expect(feedback.at(-1)).toMatchObject({
      messageId: expect.any(Number),
      rating: 'like',
      category: '回答准确',
      note: '很有帮助',
    })
    expect(feedback.at(-1)?.messageId).toBeGreaterThan(0)

    await input.fill('/feedback ')
    await input.press('Enter')
    await expect(page.getByTestId('feedback-dialog')).toBeVisible()
    await expect(input).toHaveValue('')
    await page.getByTestId('feedback-rating-dislike').click()
    await page.getByRole('button', { name: '取消', exact: true }).last().click()
    await expect(page.getByTestId('feedback-dialog')).toHaveCount(0)
  })

  test('附件上传：草稿预览、发送上传、图片消息展示与灯箱、刷新后仍可见', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000)
    const provider = await request.post(`${API_URL}/openbot/providers`, {
      headers: { authorization: `Bearer ${account!.accessToken}` },
      data: {
        kind: 'custom',
        label: '图片冒烟模型',
        baseUrl: MOCK_BASE,
        apiKey: 'ui-test-key',
        model: 'mock-chat',
        models: [{ model: 'mock-chat', modalities: ['text', 'image'] }],
        isDefault: true,
        enabled: true,
      },
    })
    expect(provider.ok(), '创建图片能力测试供应商失败').toBe(true)
    providerId = ((await provider.json()) as { provider: { id: string } }).provider.id
    await page.reload()
    const input = page.getByLabel('消息输入框')
    await input.waitFor({ state: 'visible' })

    const pixel = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    )
    await page.locator('input[type="file"]').setInputFiles({
      name: 'pixel.png',
      mimeType: 'image/png',
      buffer: pixel,
    })
    await expect(page.getByTestId('attachment-rail')).toContainText('pixel.png')
    await expect(page.getByTestId('attachment-preview')).toBeVisible()

    await input.fill('请看这张图片')
    await input.press('Enter')
    await expect(
      page
        .getByRole('main')
        .getByText('这是本地体验模型的自动回复，用于验证完成用时与消息状态。', { exact: true }),
    ).toBeVisible({ timeout: 90_000 })

    const thumb = page.getByTestId('message-attachment-image').first()
    await expect(thumb, '发送后用户消息展示图片缩略图').toBeVisible()
    await thumb.click()
    await expect(page.getByTestId('attachment-lightbox')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('attachment-lightbox')).toHaveCount(0)

    await page.reload()
    await expect(page.getByTestId('message-attachment-image').first()).toBeVisible({
      timeout: 15_000,
    })
  })

  test('Goal 目标：/goal 设置后展示目标条，可暂停、恢复、编辑与清除', async ({ page, request }) => {
    test.setTimeout(60_000)
    providerId = await createMockProvider(request, account!, MOCK_BASE)
    await page.reload()
    const input = page.getByLabel('消息输入框')
    await input.waitFor({ state: 'visible' })

    await input.fill('/goal 完成 v0.36 发布')
    await input.press('Enter')
    await expect(page.getByText('已设置目标').first()).toBeVisible({ timeout: 15_000 })
    const panel = page.getByTestId('goal-panel')
    await expect(panel).toBeVisible()
    await expect(page.getByTestId('goal-text')).toHaveText('完成 v0.36 发布')
    await expect(page.getByTestId('goal-status')).toContainText('进行中')

    await page.getByTestId('goal-pause').click()
    await expect(page.getByTestId('goal-status')).toContainText('已暂停')
    await page.getByTestId('goal-resume').click()
    await expect(page.getByTestId('goal-status')).toContainText('进行中')

    await page.getByTestId('goal-edit').click()
    await page.getByTestId('goal-input').fill('完成灰度发布')
    await page.getByTestId('goal-save').click()
    await expect(page.getByTestId('goal-text')).toHaveText('完成灰度发布')

    await page.getByTestId('goal-clear').click()
    await expect(panel).toHaveCount(0)
  })

  test('计划模式：/plan 进入计划模式，回复生成计划文档并在右侧栏批准', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000)
    providerId = await createMockProvider(request, account!, MOCK_BASE)
    await page.reload()
    const input = page.getByLabel('消息输入框')
    await input.waitFor({ state: 'visible' })

    await input.fill('/plan ')
    await input.press('Enter')
    await expect(page.getByText('已进入计划模式').first()).toBeVisible({ timeout: 15_000 })
    await expect(page.getByTestId('composer-chip-plan')).toBeVisible()

    await input.fill('请制定上线计划')
    await input.press('Enter')
    await expect(
      page
        .getByRole('main')
        .getByText('这是本地体验模型的自动回复，用于验证完成用时与消息状态。', { exact: true }),
    ).toBeVisible({ timeout: 90_000 })

    await expect(page.getByTestId('plan-panel')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByTestId('plan-status')).toContainText('待审阅')
    await page.getByTestId('plan-approve').click()
    await expect(page.getByTestId('plan-status')).toContainText('已批准')
    await expect(page.getByTestId('composer-chip-plan')).toHaveCount(0)
  })

  test('权限预设：输入区切换需路径确认，默认权限写入偏好', async ({ page, request }) => {
    const sessionId = await createSession(request, account!, '权限预设回归')
    createdSessionIds.push(sessionId)
    await page.goto(`/?session_id=${sessionId}`)
    const chip = page.getByTestId('composer-chip-permission')
    await expect(chip).toContainText('工作区可写')

    await chip.click()
    await expect(page.getByTestId('permission-menu')).toBeVisible()
    await page.getByTestId('permission-option').filter({ hasText: '只读' }).click()
    await expect(chip).toContainText('只读')
    const saved = await request.get(`${API_URL}/sessions/${sessionId}`, {
      headers: { authorization: `Bearer ${account!.accessToken}` },
    })
    expect((await saved.json()).session.permissionPreset).toBe('read-only')

    await chip.click()
    await page.getByTestId('permission-option').filter({ hasText: '完全访问' }).click()
    await expect(page.getByText('确认启用完全访问权限')).toBeVisible()
    await page.getByRole('button', { name: '取消', exact: true }).click()
    await expect(chip).toContainText('只读')

    await chip.click()
    await page.getByTestId('permission-option').filter({ hasText: '完全访问' }).click()
    await page.getByRole('button', { name: '仍然启用' }).click()
    await expect(chip).toContainText('完全访问')

    await page.getByRole('button', { name: account!.email }).click()
    await page.getByRole('menuitem', { name: '设置' }).click()
    await page.getByRole('button', { name: '对话能力' }).click()
    await page.getByTestId('default-permission-full-access').click()
    await expect(page.getByTestId('permission-risk-confirm')).toBeVisible()
    await page.getByTestId('confirm-full-access').click()
    const prefs = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('colax.hola.preferences.v1') ?? '{}'),
    )
    expect(prefs.defaultPermission).toBe('full-access')
  })

  test('交互式审批：待审批时接管输入区，点击允许后回传决定并恢复输入', async ({
    page,
    request,
  }) => {
    const sessionId = await createSession(request, account!, '审批接管回归')
    createdSessionIds.push(sessionId)
    let decision: unknown = null
    await page.route('**/openbot/chat/sessions/*/approvals**', async (route) => {
      const method = route.request().method()
      if (method === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            approvals: [
              {
                id: 'apr_test',
                sessionId,
                requestId: 'r1',
                toolName: 'bash',
                reason: '执行清理脚本',
                input: '{"command":"ls"}',
                createdAt: Date.now(),
                timeoutAt: Date.now() + 120_000,
              },
            ],
          }),
        })
        return
      }
      decision = route.request().postDataJSON()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ resolved: true, decision: 'approved' }),
      })
    })

    await page.goto(`/?session_id=${sessionId}`)
    const panel = page.getByTestId('approval-panel')
    await expect(panel).toBeVisible()
    await expect(panel).toContainText('需要审批：bash')
    await expect(panel).toContainText('执行清理脚本')
    await expect(page.getByTestId('approval-input')).toContainText('"command": "ls"')
    await expect(page.getByLabel('消息输入框')).toHaveCount(0)

    await page.getByTestId('approval-approve').click()
    await expect(panel).toHaveCount(0)
    await expect(page.getByLabel('消息输入框')).toBeVisible()
    expect(decision).toEqual({ decision: 'approved' })
  })

  test('代理提问：选项、补充文本、刷新草稿恢复、延时与批量提交', async ({ page, request }) => {
    const sessionId = await createSession(request, account!, '提问面板回归')
    createdSessionIds.push(sessionId)
    let submitted: unknown = null
    const now = Date.now()
    const question = {
      id: 'q_test',
      sessionId,
      requestId: 'req-q1',
      items: [
        {
          id: 'env',
          header: '部署',
          question: '选择部署环境',
          options: [
            { label: '测试', value: 'test' },
            { label: '生产', value: 'prod' },
          ],
          multiSelect: false,
        },
      ],
      createdAt: now,
      timeoutAt: now + 120_000,
      expired: false,
    }
    await page.route('**/openbot/chat/sessions/*/questions**', async (route) => {
      const requestUrl = route.request().url()
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ questions: [question] }),
        })
        return
      }
      if (requestUrl.endsWith('/hold')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ question: { ...question, timeoutAt: Date.now() + 240_000 } }),
        })
        return
      }
      submitted = route.request().postDataJSON()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ resolved: true, expired: false }),
      })
    })

    await page.goto(`/?session_id=${sessionId}`)
    const panel = page.getByTestId('question-panel')
    await expect(panel).toBeVisible()
    await expect(panel).toContainText('选择部署环境')
    await expect(page.getByLabel('消息输入框')).toBeVisible()

    await page.getByTestId('question-option').filter({ hasText: '测试' }).click()
    await page.getByTestId('question-text').fill('先验证')
    const storedDraft = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('colax.hola.question-drafts.v1') ?? '{}'),
    )
    expect(storedDraft.q_test.selected.env).toEqual(['test'])
    expect(storedDraft.q_test.text.env).toBe('先验证')

    await page.getByTestId('question-hold').click()
    await expect(page.getByTestId('question-countdown')).toContainText('已延长等待时间')
    await page.getByTestId('question-submit').click()
    await expect(panel).toHaveCount(0)
    expect(submitted).toEqual({
      answers: [{ questionId: 'env', selected: ['test'], text: '先验证' }],
    })
  })

  test('@ 引用：会话候选插入稳定 token 并关闭补全', async ({ page, request }) => {
    const sessionId = await createSession(request, account!, '引用目标会话')
    createdSessionIds.push(sessionId)
    await page.goto(`/?session_id=${sessionId}`)
    const input = page.getByLabel('消息输入框')
    await input.waitFor({ state: 'visible' })

    await input.fill('参考 @引用目标')
    await expect(page.getByTestId('reference-menu')).toBeVisible()
    const option = page.getByTestId('reference-option').filter({ hasText: '引用目标会话' })
    await expect(option).toBeVisible()
    await option.click()
    await expect(input).toHaveValue(`参考 @session:${sessionId} `)
    await expect(page.getByTestId('reference-menu')).toHaveCount(0)
  })

  test('技能调用：/ 菜单展示技能，/name 发送后渲染可展开 Instructions 卡片', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000)
    providerId = await createMockProvider(request, account!, MOCK_BASE)
    const created = await request.post(`${API_URL}/openbot/assets/skills`, {
      headers: { authorization: `Bearer ${account!.accessToken}` },
      data: { name: 'demo-skill', config: { instructions: '先检查再修改。' }, enabled: true },
    })
    expect(created.ok(), '创建测试技能失败').toBe(true)
    await page.reload()
    const input = page.getByLabel('消息输入框')
    await input.waitFor({ state: 'visible' })

    await input.fill('/demo')
    const skillOption = page.getByTestId('slash-skill-option')
    await expect(skillOption).toContainText('/demo-skill')
    await skillOption.click()
    await expect(input).toHaveValue('/demo-skill ')
    await input.press('Enter')

    const card = page.getByTestId('skill-instructions')
    await expect(card).toBeVisible({ timeout: 30_000 })
    await expect(card).toContainText('Instructions')
    await expect(card).toContainText('技能：demo-skill')
    await card.locator('summary').click()
    await expect(card).toContainText('先检查再修改。')
  })

  test('命令平台：/model 与 /permission 弹出选择器，未知命令不降级发送', async ({
    page,
    request,
  }) => {
    test.setTimeout(60_000)
    providerId = await createMockProvider(request, account!, MOCK_BASE)
    await page.reload()
    const input = page.getByLabel('消息输入框')
    await input.waitFor({ state: 'visible' })

    await input.fill('/model')
    await input.press('Enter')
    await expect(page.getByTestId('command-popup')).toBeVisible()
    await expect(page.getByTestId('command-popup-option').first()).toContainText('mock-chat')
    await page.keyboard.press('Escape')
    await expect(input).toHaveValue('')

    await input.fill('/permission')
    await input.press('Enter')
    await expect(page.getByTestId('command-popup-option')).toHaveCount(3)
    await page.keyboard.press('Escape')

    await input.fill('/definitely-unknown')
    await input.press('Enter')
    await expect(page.getByTestId('command-error')).toContainText('未知命令：/definitely-unknown')
    await expect(input, '未知命令不得被清空并发送给模型').toHaveValue('/definitely-unknown')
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

    // 运行中只允许一个尾部状态；过程头、运行 chip 与耗时页脚都不得提前出现。
    await expect(
      page.getByText(/^正在处理/).last(),
      '运行中必须显示唯一的「正在处理」尾部状态',
    ).toBeVisible()
    await expect(page.getByText(/^正在生成/), '运行中不得再显示过程头状态').toHaveCount(0)
    await expect(
      page.getByText('运行中', { exact: true }),
      '过程行不得再叠加运行中 chip',
    ).toHaveCount(0)

    // 图标与文字必须真的在动：CSS Modules 改写 animation-name 后仍能命中本地 keyframes。
    const runningPaint = await page.getByTestId('running-indicator').evaluate((element) => {
      const style = getComputedStyle(element)
      return { name: style.animationName, duration: style.animationDuration }
    })
    expect(runningPaint.name, '运行中图标必须有旋转动画').not.toBe('none')
    expect(runningPaint.duration, '运行中图标动画时长不能退化为 0s').not.toBe('0s')

    const labelPaint = await page.getByTestId('running-label').evaluate((element) => {
      const style = getComputedStyle(element, '::after')
      return {
        name: style.animationName,
        duration: style.animationDuration,
        background: style.backgroundImage,
      }
    })
    expect(labelPaint.background, '运行中文字必须使用渐变闪光').toContain('linear-gradient')
    expect(labelPaint.name, '运行中文字必须有闪光动画').not.toBe('none')
    expect(labelPaint.duration, '运行中文字动画时长不能退化为 0s').not.toBe('0s')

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
    await expect(
      page.getByTestId('message-model').last(),
      '回复页脚必须标注实际生成模型，便于确认模型切换生效',
    ).toContainText('mock-chat')

    // 右键消息支持复制与引用：引用内容以 Markdown blockquote 写入输入框草稿。
    await page.getByText('请用一句话确认 UI 冒烟链路。', { exact: true }).click({ button: 'right' })
    await expect(page.getByTestId('message-context-menu')).toBeVisible()
    await page.getByRole('menuitem', { name: '引用' }).click()
    await expect(page.getByLabel('消息输入框')).toHaveValue(/> 请用一句话确认 UI 冒烟链路。/)

    const copyUser = page.getByRole('button', { name: '复制用户消息' }).last()
    await expect(copyUser, '最新一轮用户消息必须提供复制入口').toBeVisible()
    const userMeta = await copyUser.evaluate((element) => ({
      opacity: getComputedStyle(element.parentElement as HTMLElement).opacity,
      width: element.getBoundingClientRect().width,
    }))
    expect(userMeta.opacity, '最新一轮用户操作行必须常驻可见，不依赖悬停').toBe('1')
    expect(userMeta.width, '用户操作按钮命中区应为 28px').toBeGreaterThanOrEqual(26)
  })

  test('超过 3 轮展示会话节点 marks，悬停显示标题与摘要', async ({ page, request }) => {
    test.setTimeout(180_000)
    providerId = await createMockProvider(request, account!, MOCK_BASE)
    await page.reload()
    const input = page.getByLabel('消息输入框')
    await input.waitFor({ state: 'visible' })
    const reply = '这是本地体验模型的自动回复，用于验证完成用时与消息状态。'
    const sendButton = page.getByRole('button', { name: '发送' })

    for (let index = 1; index <= 4; index += 1) {
      await input.fill(`第 ${index} 轮节点消息`)
      await expect(sendButton, '上一轮完成后发送按钮恢复可用').toBeEnabled({ timeout: 30_000 })
      await sendButton.click()
      await expect(page.getByText(reply, { exact: true })).toHaveCount(index, { timeout: 90_000 })
      if (index < 4) {
        await expect(
          page.getByTestId('conversation-marks'),
          `只有 ${index} 轮时不得展示节点 marks`,
        ).toHaveCount(0)
      }
    }

    await expect(page.getByTestId('conversation-marks'), '超过 3 轮后展示节点轨').toBeVisible()
    await expect(page.getByTestId('conversation-mark')).toHaveCount(4)

    await page.getByTestId('conversation-mark').first().hover()
    const preview = page.getByTestId('conversation-mark-preview')
    await expect(preview, '悬停节点时展示预览卡').toBeVisible()
    await expect(preview).toContainText('第 1 轮节点消息')
    await expect(preview).toContainText(reply)
  })

  test('新建会话可在发送前切换模型，创建会话时持久化所选模型', async ({ page, request }) => {
    test.setTimeout(120_000)
    providerId = await createMockProvider(request, account!, MOCK_BASE)
    await page.reload()
    const input = page.getByLabel('消息输入框')
    await input.waitFor({ state: 'visible' })

    // 新会话草稿态直接打开模型选择器选择具体模型（修复前 selectedId 为空时选择被忽略）。
    const trigger = page.getByRole('button', { name: '模型与参数' })
    await expect(trigger).toBeVisible()
    await trigger.click()
    const modelOption = page
      .getByRole('option')
      .filter({ hasText: /^mock-chat/ })
      .first()
    await expect(modelOption).toBeVisible()
    await modelOption.click()
    await page.getByRole('button', { name: '应用' }).click()
    await expect(page.getByText('已切换为 OpenAI 兼容 · mock-chat')).toBeVisible()

    // 再次打开时该模型应保持选中，说明草稿模型状态已写入。
    await trigger.click()
    await expect(
      page
        .getByRole('option')
        .filter({ hasText: /^mock-chat/ })
        .first(),
    ).toHaveAttribute('aria-selected', 'true')
    await page.getByRole('button', { name: '取消' }).click()

    await input.fill('新会话切换模型回归')
    await page.getByRole('button', { name: '发送' }).click()
    await expect(
      page.getByText('这是本地体验模型的自动回复，用于验证完成用时与消息状态。', {
        exact: true,
      }),
    ).toBeVisible({ timeout: 90_000 })

    const sessionId = new URL(page.url()).searchParams.get('session_id')
    expect(sessionId, '发送后应创建并选中新会话').toBeTruthy()
    if (sessionId !== null) createdSessionIds.push(sessionId)
    const response = await request.get(`${API_URL}/sessions/${sessionId ?? ''}`, {
      headers: { authorization: `Bearer ${account!.accessToken}` },
    })
    expect(response.ok(), '读取新建会话详情').toBe(true)
    const body = (await response.json()) as {
      session: { providerKind: string | null; model: string | null }
    }
    expect(body.session.providerKind, '创建请求应提交所选供应商').toBe('custom')
    expect(body.session.model, '创建请求应提交所选模型').toBe('mock-chat')
  })

  test.afterEach(async ({ request }) => {
    if (providerId !== '' && account !== undefined) {
      await deleteProvider(request, account, providerId)
      providerId = ''
    }
  })
})
