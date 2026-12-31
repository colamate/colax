/**
 * @name hub.spec.ts
 * @description Hub Playwright UI 用例：目录/详情、审核台、发布校验、需求与异常状态。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { expect, test } from '@playwright/test'

import { defaultState, installHubApiMock, seedUserCookie } from './mock-api'

test.describe('资源目录与详情（匿名）', () => {
  test('匿名浏览公开目录，筛选类型并查看脱敏 manifest 详情', async ({ page }) => {
    await installHubApiMock(page)
    await page.goto('/')
    await expect(page.getByRole('heading', { name: '资源目录' })).toBeVisible()
    await expect(page.getByTestId('asset-card')).toHaveCount(2)
    await expect(page.getByText('待审研究代理')).toHaveCount(0)

    await page.getByLabel('类型').selectOption('mcp')
    await expect(page.getByTestId('asset-card')).toHaveCount(1)
    await expect(page.getByText('云端检索 MCP')).toBeVisible()

    await page.getByRole('link', { name: '云端检索 MCP' }).click()
    await expect(page).toHaveURL(/\/assets\/asset-mcp-2$/)
    await expect(page.getByRole('heading', { name: '云端检索 MCP' })).toBeVisible()
    await expect(page.getByTestId('manifest-preview')).toContainText('streamable-http')
    await expect(page.getByRole('heading', { name: '版本历史' })).toBeVisible()
  })

  test('未发布资产详情返回 404 中文提示并可重试', async ({ page }) => {
    const state = defaultState()
    await installHubApiMock(page, state)
    await page.goto('/assets/asset-draft-3')
    await expect(page.getByText(/资产不存在或无权查看/)).toBeVisible()
    await expect(page.getByRole('button', { name: '重试' })).toBeVisible()

    state.assets.find((item) => item.id === 'asset-draft-3')!.status = 'published'
    await page.getByRole('button', { name: '重试' }).click()
    await expect(page.getByRole('heading', { name: '待审研究代理' })).toBeVisible()
  })

  test('空态、接口错误态与加载态均有明确反馈', async ({ page }) => {
    const state = defaultState()
    await installHubApiMock(page, state)
    await page.goto('/')
    await page.getByLabel('类型').selectOption('agent')
    await expect(page.getByText('没有匹配的资源')).toBeVisible()
    await page.getByRole('button', { name: '清除筛选' }).first().click()
    await expect(page.getByTestId('asset-card')).toHaveCount(2)

    state.catalogError = '服务暂时不可用'
    await page.getByRole('button', { name: '查询' }).click()
    await expect(page.getByText('加载失败')).toBeVisible()
    await expect(page.getByText('服务暂时不可用')).toBeVisible()

    state.catalogError = undefined
    state.catalogDelayMs = 800
    await page.getByRole('button', { name: '重试' }).click()
    await expect(page.getByRole('status', { name: '加载中' })).toBeVisible()
    await expect(page.getByTestId('asset-card')).toHaveCount(2)
  })

  test('匿名点击安装到 Hola 跳转用户中心并保留落地地址', async ({ page }) => {
    await installHubApiMock(page)
    await page.route('http://127.0.0.1:5177/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>ULOGIN</h1>' }),
    )
    await page.goto('/')
    await page.getByRole('button', { name: '安装到 Hola' }).first().click()
    await expect(page).toHaveURL(/127\.0\.0\.1:5177\/auth\/login\?target=/)
    await expect(page.getByRole('heading', { name: 'ULOGIN' })).toBeVisible()
  })
})

test.describe('用户发布与安装', () => {
  test('发布表单字段校验、明文密钥报错与提交审核闭环', async ({ page }) => {
    const state = defaultState()
    await installHubApiMock(page, state)
    await seedUserCookie(page)
    await page.goto('/me/assets/new')

    await page.getByRole('button', { name: '创建草稿' }).click()
    await expect(
      page.getByText('名称仅支持小写字母、数字、点、下划线与连字符，长度 2-64'),
    ).toBeVisible()
    await expect(page.getByText('展示名称需为 1-80 字')).toBeVisible()

    await page.getByLabel('唯一名称').fill('new-reviewer')
    await page.getByLabel('展示名称').fill('新审查助手')
    await page.getByLabel('描述').fill('用于代码审查的 Skill')
    await page
      .getByLabel('Manifest JSON')
      .fill(JSON.stringify({ apiKey: 'sk-ABCDEFGHIJKLMNOPQRSTUVWXYZ' }))
    await page.getByRole('button', { name: '创建草稿' }).click()
    await expect(page.getByText(/manifest 含明文密钥字段/)).toBeVisible()

    await page
      .getByLabel('Manifest JSON')
      .fill(
        JSON.stringify({ content: '---\nname: new-reviewer\n---\n', token: '${HUB_SECRET:KEY}' }),
      )
    await page.getByRole('button', { name: '保存并提交审核' }).click()
    await expect(page).toHaveURL(/\/assets\/asset-4$/)
    await expect(page.getByRole('heading', { name: '新审查助手' })).toBeVisible()
    await expect(page.getByText('待审核')).toBeVisible()
    expect(state.assets.find((item) => item.id === 'asset-4')?.status).toBe('pending_review')
  })

  test('重复名称返回 409 中文提示且保留已填内容', async ({ page }) => {
    await installHubApiMock(page)
    await seedUserCookie(page)
    await page.goto('/me/assets/new')
    await page.getByLabel('唯一名称').fill('code-review-skill')
    await page.getByLabel('展示名称').fill('重复名称资源')
    await page.getByRole('button', { name: '创建草稿' }).click()
    await expect(page.getByText('同类型下已有同名资产，请更换名称').first()).toBeVisible()
    await expect(page.getByLabel('展示名称')).toHaveValue('重复名称资源')
  })

  test('登录用户安装资源后可在我的安装中卸载', async ({ page }) => {
    await installHubApiMock(page)
    await seedUserCookie(page)
    await page.goto('/')
    await page.getByRole('button', { name: '安装到 Hola' }).first().click()
    await expect(page.getByText(/已安装「代码审查技能」到 Hola/)).toBeVisible()

    await page.getByRole('link', { name: '我的发布' }).click()
    await expect(page).toHaveURL(/\/me$/)
    await page.getByRole('tab', { name: /我的安装/ }).click()
    await expect(page.getByText('代码审查技能')).toBeVisible()
    await page.getByRole('button', { name: '卸载' }).click()
    await expect(page.getByText('确认卸载该资源？')).toBeVisible()
    await page.getByRole('button', { name: '确认卸载' }).click()
    await expect(page.getByText('尚未安装任何 Hub 资源')).toBeVisible()
  })
})

test.describe('审核台（manager JWT）', () => {
  test('管理员登录失败中文提示、通过后队列展示并可批准资产', async ({ page }) => {
    const state = defaultState()
    await installHubApiMock(page, state)
    await page.goto('/reviews')
    await expect(page.getByRole('heading', { name: /审核台管理员登录/ })).toBeVisible()

    await page.getByLabel('管理员邮箱').fill('admin@example.com')
    await page.getByLabel('密码').fill('wrong')
    await page.getByRole('button', { name: '登录审核台' }).click()
    await expect(page.getByText('管理员邮箱或密码不正确')).toBeVisible()

    await page.getByLabel('密码').fill('admin123')
    await page.getByRole('button', { name: '登录审核台' }).click()
    await expect(page.getByText('待审研究代理')).toBeVisible()
    await page.getByRole('button', { name: '审核详情' }).click()
    await expect(page).toHaveURL(/\/reviews\/asset-draft-3$/)
    await expect(page.getByTestId('manifest-preview')).toBeVisible()

    await page.getByRole('button', { name: '通过并发布' }).click()
    await expect(page.getByText('已通过审核并发布')).toBeVisible()
    expect(state.assets.find((item) => item.id === 'asset-draft-3')?.status).toBe('published')
  })

  test('驳回必须填写意见，填写后可驳回并写入审核意见', async ({ page }) => {
    const state = defaultState()
    await installHubApiMock(page, state)
    await page.goto('/reviews')
    await page.getByLabel('管理员邮箱').fill('admin@example.com')
    await page.getByLabel('密码').fill('admin123')
    await page.getByRole('button', { name: '登录审核台' }).click()
    await page.getByRole('button', { name: '审核详情' }).click()

    await page.getByRole('button', { name: '驳回' }).click()
    await expect(page.getByText('驳回必须填写审核意见')).toBeVisible()
    await page.getByLabel('审核意见（驳回必填）').fill('请补齐密钥占位符')
    await page.getByRole('button', { name: '驳回' }).click()
    await expect(page.getByText('已驳回并通知作者')).toBeVisible()
    expect(state.assets.find((item) => item.id === 'asset-draft-3')?.reviewNote).toBe(
      '请补齐密钥占位符',
    )
  })

  test('无效管理员令牌触发 403 权限不足中文引导', async ({ page }) => {
    await installHubApiMock(page)
    await page.addInitScript(() => {
      localStorage.setItem('colax.hub.manager.v1', JSON.stringify({ accessToken: 'bad-token' }))
    })
    await page.goto('/reviews')
    await expect(page.getByText('此操作需要 Hub 管理员身份')).toBeVisible()
  })
})

test.describe('需求看板与详情', () => {
  test('看板/列表切换、平台筛选、投票与评论', async ({ page }) => {
    const state = defaultState()
    await installHubApiMock(page, state)
    await seedUserCookie(page)
    await page.goto('/requirements')

    await expect(page.getByTestId('requirement-board')).toBeVisible()
    await expect(page.getByTestId('requirement-card')).toHaveCount(2)
    await page.getByRole('button', { name: '列表' }).click()
    await expect(page.getByTestId('requirement-row')).toHaveCount(2)

    await page.getByLabel('平台').selectOption('hola')
    await expect(page.getByTestId('requirement-row')).toHaveCount(1)
    await expect(page.getByText('支持会话批量导出')).toBeVisible()

    await page.getByRole('button', { name: /为「支持会话批量导出」投票/ }).click()
    await expect(page.getByRole('button', { name: /当前 4 票/ })).toBeVisible()

    await page.getByRole('link', { name: '支持会话批量导出' }).click()
    await expect(page).toHaveURL(/\/requirements\/req-1$/)
    await page.getByRole('button', { name: '发表评论' }).click()
    await expect(page.getByText('请填写 1-1000 字内容')).toBeVisible()

    await page.getByLabel('发表评论（1-1000 字）').fill('建议支持按时间范围筛选')
    await page.getByRole('button', { name: '发表评论' }).click()
    await expect(page.getByText('建议支持按时间范围筛选')).toBeVisible()
    expect(state.requirements[0]?.comments.length).toBe(1)
  })

  test('需求接口失败就地展示错误并可重试', async ({ page }) => {
    const state = defaultState()
    state.requirementsError = '需求服务暂不可用'
    await installHubApiMock(page, state)
    await page.goto('/requirements')
    await expect(page.getByText('加载失败')).toBeVisible()
    await expect(page.getByText('需求服务暂不可用')).toBeVisible()
    state.requirementsError = undefined
    await page.getByRole('button', { name: '重试' }).click()
    await expect(page.getByTestId('requirement-board')).toBeVisible()
  })

  test('Esc 可关闭提交需求弹窗', async ({ page }) => {
    await installHubApiMock(page)
    await seedUserCookie(page)
    await page.goto('/requirements')
    await page.getByRole('button', { name: '提交需求' }).click()
    await expect(page.getByRole('dialog', { name: '提交新需求' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: '提交新需求' })).toHaveCount(0)
  })
})
