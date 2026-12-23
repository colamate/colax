/**
 * @name manager-ui.spec.ts
 * @description 自动化测试：Alpha Admin 登录、顶栏导航、看板、运营商 CRUD 与用户查询
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { expect, test } from '@playwright/test'

const ADMIN_EMAIL = process.env.SEED_MANAGER_EMAIL ?? 'admin@colajs.com'
const ADMIN_PASSWORD = process.env.SEED_MANAGER_PASSWORD ?? 'colax-admin-dev'
const API_URL = process.env.MANAGER_API_URL ?? 'http://127.0.0.1:3000'

test('Alpha Admin 登录后可按一级/二级/三级菜单进入 Hola 页面并管理运营商', async ({
  page,
  request,
}) => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  const userEmail = `ui-alpha-${suffix}@colax.ui.test`
  const registered = await request.post(`${API_URL}/auth/register`, {
    data: { email: userEmail, password: 'password-123', displayName: 'Alpha UI 用户' },
  })
  expect(registered.ok(), '创建 UI 测试用户失败').toBe(true)

  await page.goto('/')
  await page.locator('#manager-email').fill(ADMIN_EMAIL)
  await page.locator('#manager-password').fill(ADMIN_PASSWORD)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page.getByTestId('primary-nav-home')).toBeVisible()
  await expect(page.getByText('Alpha').first()).toBeVisible()
  await expect(page).toHaveURL(/\/home$/)
  const scrollLayout = await page.evaluate(() => {
    const main = document.querySelector('main')
    return {
      mainOverflowY: main === null ? '' : getComputedStyle(main).overflowY,
      documentScrollable:
        document.scrollingElement !== null &&
        document.scrollingElement.scrollHeight > window.innerHeight,
    }
  })
  expect(scrollLayout.mainOverflowY, '仅主内容区滚动').toBe('auto')
  expect(scrollLayout.documentScrollable, '页面本身不应出现整体滚动').toBe(false)
  await expect(page.getByTestId('manager-sidebar')).toBeVisible()
  await expect(page.getByTestId('manager-sidebar').getByTestId('account-menu')).toBeVisible()
  await expect(page.getByTestId('manager-sidebar')).toContainText('admin@colajs.com')

  await page.getByTestId('sidebar-toggle').click()
  await expect(page.getByTestId('manager-sidebar')).toHaveAttribute('data-collapsed', 'true')
  await expect(page.getByTestId('sidebar-toggle')).toHaveAttribute('aria-expanded', 'false')
  await page.getByTestId('sidebar-toggle').click()
  await expect(page.getByTestId('manager-sidebar')).toHaveAttribute('data-collapsed', 'false')
  await expect(page.getByTestId('sidebar-toggle')).toHaveAttribute('aria-expanded', 'true')

  await page.getByTestId('primary-nav-hola').click()
  await expect(page).toHaveURL(/\/hola\/sessions\/dashboard\?granularity=day$/)
  await expect(page.getByTestId('hola-nav-session-dashboard')).toBeVisible()
  await expect(page.getByTestId('hola-nav-session-logs')).toBeVisible()
  await expect(page.getByTestId('hola-nav-operator-dashboard')).toBeVisible()
  await expect(page.getByTestId('hola-nav-operators')).toBeVisible()
  await expect(page.getByTestId('hola-nav-user-query')).toBeVisible()

  // 二级菜单分组可折叠与展开（Ant Design Menu SubMenu）。
  const sessionsToggle = page.getByTestId('hola-group-toggle-sessions')
  await expect(page.getByTestId('hola-nav-session-dashboard')).toBeVisible()
  await sessionsToggle.click()
  await expect(page.getByTestId('hola-nav-session-dashboard')).toBeHidden()
  await sessionsToggle.click()
  await expect(page.getByTestId('hola-nav-session-dashboard')).toBeVisible()

  await expect(page.getByTestId('metric-session-users')).toBeVisible()
  await page.getByTestId('granularity-week').click()
  await expect(page).toHaveURL(/\/hola\/sessions\/dashboard\?granularity=week$/)
  await expect(page.getByTestId('dashboard-point')).toHaveCount(8)

  await page.getByTestId('hola-nav-session-logs').click()
  await expect(page).toHaveURL(/\/hola\/sessions\/logs\?searchField=all$/)
  await expect(page.getByTestId('session-search-field')).toBeVisible()

  await page.getByTestId('hola-nav-operator-dashboard').click()
  await expect(page).toHaveURL(/\/hola\/operators\/dashboard\?granularity=day$/)
  await expect(page.getByTestId('operator-dashboard-filter')).toBeVisible()

  const code = `ui_op_${suffix.replace(/[^a-z0-9]/gi, '_').toLowerCase()}`
  const name = `UI 运营商 ${suffix}`
  await page.getByTestId('hola-nav-operators').click()
  await expect(page).toHaveURL(/\/hola\/operators\?status=all$/)
  await page.getByTestId('operator-create').click()
  const dialog = page.getByTestId('operator-dialog')
  await dialog.locator('#operator-code').fill(code)
  await dialog.locator('#operator-name').fill(name)
  await dialog.getByTestId('operator-save').click()
  await expect(dialog).toHaveCount(0)
  const row = page.getByTestId('operator-row').filter({ hasText: name })
  await expect(row).toBeVisible()
  await row.getByRole('button', { name: '删除' }).click()
  await page.getByRole('button', { name: '删除', exact: true }).last().click()
  await expect(page.getByTestId('operator-row').filter({ hasText: name })).toHaveCount(0)

  await page.getByTestId('hola-nav-user-query').click()
  await expect(page).toHaveURL(/\/hola\/users\?status=all$/)
  const search = page.locator('#users-search')
  await expect(search).toBeVisible()
  await search.fill(userEmail)
  const userRow = page.getByRole('row').filter({ hasText: userEmail })
  await expect(userRow).toBeVisible({ timeout: 10_000 })
  await expect(userRow.getByRole('button', { name: '加入黑名单' })).toBeVisible()
  await userRow.getByRole('button', { name: '详情' }).click()
  await expect(page.getByTestId('user-detail-dialog')).toBeVisible()
  await expect(page.getByTestId('user-operator-select')).toBeVisible()
  await page.getByRole('button', { name: '关闭', exact: true }).last().click()
  await expect(page.getByTestId('user-detail-dialog')).toBeHidden()

  await page.getByTestId('primary-nav-permissions').click()
  await expect(page).toHaveURL(/\/permissions\?tab=roles$/)
  await page.getByRole('tab', { name: '审计日志' }).click()
  await expect(page).toHaveURL(/\/permissions\?tab=audit$/)
  await expect(
    page.getByTestId('sidebar-nav-permissions-audit').locator('xpath=ancestor::li[1]'),
  ).toHaveClass(/ant-menu-item-selected/)
})
