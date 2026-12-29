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
  await page.getByTestId('operator-save').click()
  await expect(dialog).toContainText('运营商编码需为')
  await expect(dialog).toContainText('请输入运营商名称')
  await dialog.locator('#operator-code').fill(code)
  await dialog.locator('#operator-name').fill(name)
  await page.getByTestId('operator-save').click()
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
  await expect(page.locator('.ant-tabs'), '权限管理不再展示重复页签').toHaveCount(0)
  await page.getByTestId('sidebar-nav-permissions-audit').click()
  await expect(page).toHaveURL(/\/permissions\?tab=audit$/)
  await expect(page.locator('.ant-tabs'), '切换侧栏分区仍不出现页签').toHaveCount(0)
  await expect(
    page.getByTestId('sidebar-nav-permissions-audit').locator('xpath=ancestor::li[1]'),
  ).toHaveClass(/ant-menu-item-selected/)
})

test('会话看板排版具备主次层级且文本不换行错乱', async ({ page }) => {
  await page.goto('/')
  await page.locator('#manager-email').fill(ADMIN_EMAIL)
  await page.locator('#manager-password').fill(ADMIN_PASSWORD)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await page.getByTestId('primary-nav-hola').click()
  await expect(page.getByTestId('metric-session-users')).toBeVisible()
  await expect(page.getByTestId('dashboard-point')).toHaveCount(7)
  await expect(page.getByText('共 7 个周期')).toBeVisible()

  const layout = await page.evaluate(() => {
    const users = document.querySelector('[data-testid="metric-session-users"]')
    const sessions = document.querySelector('[data-testid="metric-session-count"]')
    const panelHead = document.querySelector('[class*="panelHead"]')
    if (!(users instanceof HTMLElement) || !(sessions instanceof HTMLElement)) return null
    const hints = Array.from(document.querySelectorAll('[class*="metricHint"]'))
    const headers = Array.from(document.querySelectorAll('.ant-table-thead th'))
    return {
      nestedCard: users.parentElement?.closest('.ant-card') !== null,
      primaryFontSize: parseFloat(
        getComputedStyle(sessions.querySelector('.ant-statistic-content')!).fontSize,
      ),
      secondaryFontSize: parseFloat(
        getComputedStyle(users.querySelector('.ant-statistic-content')!).fontSize,
      ),
      usersPadding: getComputedStyle(users.querySelector('.ant-card-body')!).padding,
      sessionsPadding: getComputedStyle(sessions.querySelector('.ant-card-body')!).padding,
      panelHeadPadding: panelHead === null ? '' : getComputedStyle(panelHead).padding,
      sameHeight:
        Math.abs(users.getBoundingClientRect().height - sessions.getBoundingClientRect().height) <
        1,
      hintsSingleLine: hints.every(
        (el) => el.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth,
      ),
      headersSingleLine: headers.every(
        (el) => el.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth,
      ),
    }
  })
  expect(layout).not.toBeNull()
  expect(layout?.nestedCard, '指标卡不应嵌套在外层 Card 内形成双层留白').toBe(false)
  expect(layout?.primaryFontSize, '主指标数值应大于辅助指标').toBeGreaterThan(
    layout?.secondaryFontSize ?? 0,
  )
  expect(layout?.usersPadding).toBe(layout?.sessionsPadding)
  expect(layout?.usersPadding, '指标卡与分区标题内边距应对齐').toBe(layout?.panelHeadPadding)
  expect(layout?.sameHeight, '并排指标卡应等高').toBe(true)
  expect(layout?.hintsSingleLine, '指标说明不得换行或截断').toBe(true)
  expect(layout?.headersSingleLine, '表头不得换行').toBe(true)

  await page.getByTestId('granularity-week').click()
  await expect(page.getByTestId('dashboard-point')).toHaveCount(8)
  const weekLabelsSingleLine = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-testid="dashboard-point"] td:first-child')).every(
      (el) => el.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth,
    ),
  )
  expect(weekLabelsSingleLine, '按周时间区间标签不得换行').toBe(true)
})

test('各级菜单与按钮均有图标，主题选项可实时调整并恢复默认', async ({ page }) => {
  await page.goto('/')
  await page.locator('#manager-email').fill(ADMIN_EMAIL)
  await page.locator('#manager-password').fill(ADMIN_PASSWORD)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page.getByTestId('primary-nav-home')).toBeVisible()

  const buttonIconGaps = await page.evaluate(() =>
    Array.from(document.querySelectorAll('button.ant-btn'))
      .map((btn) => {
        const icon = btn.querySelector('.ant-btn-icon')
        const label = Array.from(btn.children).find(
          (child) => !child.classList.contains('ant-btn-icon') && child.textContent?.trim(),
        )
        if (icon === null || label === undefined) return null
        return Math.round(label.getBoundingClientRect().left - icon.getBoundingClientRect().right)
      })
      .filter((gap): gap is number => gap !== null),
  )
  expect(buttonIconGaps.length, '应存在带文字与图标的按钮').toBeGreaterThan(0)
  expect(new Set(buttonIconGaps), '按钮图标与文字间距统一为 2px').toEqual(new Set([2]))

  const primaryNavLayout = await page.evaluate(() => {
    const header = document.querySelector('header.ant-layout-header')!
    return {
      headerHeight: Math.round(header.getBoundingClientRect().height),
      items: Array.from(document.querySelectorAll('.ant-menu-horizontal .ant-menu-item')).map(
        (item) => {
          const icon = item.querySelector('.anticon')
          const label =
            item.querySelector('[data-testid]') ?? item.querySelector('.ant-menu-title-content')
          return {
            height: Math.round(item.getBoundingClientRect().height),
            fontSize: getComputedStyle(item).fontSize,
            gap:
              icon && label
                ? Math.round(
                    label.getBoundingClientRect().left - icon.getBoundingClientRect().right,
                  )
                : null,
          }
        },
      ),
    }
  })
  expect(primaryNavLayout.items.length).toBeGreaterThan(0)
  expect(
    new Set(primaryNavLayout.items.map((item) => item.height)),
    '一级导航行高应与顶栏等高',
  ).toEqual(new Set([primaryNavLayout.headerHeight]))
  expect(
    new Set(primaryNavLayout.items.map((item) => item.gap)),
    '一级导航图标与文字间距为 4px',
  ).toEqual(new Set([4]))
  expect(
    new Set(primaryNavLayout.items.map((item) => item.fontSize)),
    '一级导航文字比正文大 2px',
  ).toEqual(new Set(['15px']))

  const shellLayout = await page.evaluate(() => {
    const sider = document.querySelector('aside.ant-layout-sider')!
    const header = document.querySelector('header.ant-layout-header')!
    const brand = sider.querySelector('[class*="brand"]')!
    return {
      siderLeft: Math.round(sider.getBoundingClientRect().left),
      siderTop: Math.round(sider.getBoundingClientRect().top),
      brandTop: Math.round(brand.getBoundingClientRect().top),
      brandLeft: Math.round(brand.getBoundingClientRect().left),
      headerLeft: Math.round(header.getBoundingClientRect().left),
      headerTop: Math.round(header.getBoundingClientRect().top),
    }
  })
  expect(shellLayout.siderLeft, '左侧栏贴左').toBe(0)
  expect(shellLayout.siderTop, '左侧栏置顶').toBe(0)
  expect(shellLayout.brandTop, 'Logo 位于左侧栏顶部').toBe(0)
  expect(shellLayout.brandLeft).toBe(0)
  expect(shellLayout.headerLeft, '顶栏位于左侧栏右侧').toBeGreaterThanOrEqual(224)
  expect(shellLayout.headerTop).toBe(0)

  await page.getByTestId('primary-nav-hola').click()
  await expect(page.getByTestId('hola-nav-user-query')).toBeVisible()

  const secondaryNav = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll(
        'aside .ant-menu-inline .ant-menu-item, aside .ant-menu-inline .ant-menu-submenu-title',
      ),
    )
      .map((item) => {
        const icon = item.querySelector('.anticon')
        const label =
          item.querySelector('[data-testid^="hola-group-toggle-"]') ??
          item.querySelector('.ant-menu-title-content')
        return {
          level: item.classList.contains('ant-menu-submenu-title') ? 'secondary' : 'tertiary',
          fontSize: getComputedStyle(item).fontSize,
          fontWeight: getComputedStyle(item).fontWeight,
          gap:
            icon && label
              ? Math.round(label.getBoundingClientRect().left - icon.getBoundingClientRect().right)
              : null,
        }
      })
      .filter(
        (entry): entry is { level: string; fontSize: string; fontWeight: string; gap: number } =>
          entry.gap !== null,
      ),
  )
  expect(secondaryNav.length, '应存在带图标的二级/三级菜单').toBeGreaterThan(0)
  expect(
    new Set(secondaryNav.map((entry) => entry.gap)),
    '二级/三级导航图标与文字间距统一为 4px',
  ).toEqual(new Set([4]))
  expect(
    new Set(
      secondaryNav.filter((entry) => entry.level === 'secondary').map((entry) => entry.fontSize),
    ),
    '二级菜单按苹果侧栏标准使用 13px',
  ).toEqual(new Set(['13px']))
  expect(
    new Set(
      secondaryNav.filter((entry) => entry.level === 'tertiary').map((entry) => entry.fontSize),
    ),
    '三级菜单按苹果侧栏标准使用 12px',
  ).toEqual(new Set(['12px']))
  expect(
    new Set(secondaryNav.map((entry) => entry.fontWeight)),
    '二/三级菜单使用 500 字重',
  ).toEqual(new Set(['500']))

  const tablePadding = await page.evaluate(() => {
    const th = document.querySelector('.ant-table-thead th')
    return th === null ? '' : getComputedStyle(th).paddingLeft
  })
  expect(tablePadding, '表格内容应保留内间距，不得贴边').toBe('12px')

  const navWithoutIcon = await page.evaluate(() =>
    Array.from(document.querySelectorAll('aside .ant-menu-item, aside .ant-menu-submenu-title'))
      .filter((el) => el.querySelector('.anticon') === null)
      .map((el) => el.textContent?.trim() ?? ''),
  )
  expect(navWithoutIcon, '一级/二级/三级菜单必须全部带图标').toEqual([])

  const buttonWithoutIcon = await page.evaluate(() =>
    Array.from(document.querySelectorAll('button.ant-btn'))
      .filter((el) => el.querySelector('.anticon') === null)
      .map((el) => el.textContent?.trim() || el.getAttribute('aria-label') || ''),
  )
  expect(buttonWithoutIcon, '所有按钮必须带图标').toEqual([])

  await page.getByTestId('account-menu').click()
  await expect(page.getByTestId('settings-theme-option')).toBeVisible()
  await expect(page.getByText('外观', { exact: true })).toHaveCount(0)
  await expect(page.getByText('布局密度', { exact: true })).toHaveCount(0)

  await page.getByTestId('settings-theme-option').click()
  await expect(page.getByTestId('theme-json')).toContainText('"fontSize": 13')
  await expect(page.getByTestId('theme-json')).toContainText('"colorPrimary": "#0c45ff"')
  await expect(page.getByTestId('theme-json')).toContainText('"wireframe": false')

  await expect(page.getByTestId('theme-preview')).toBeVisible()
  const themeLayout = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('[class*="fieldRow"]'))
    const rightEdges = rows.map((row) =>
      Math.round(row.lastElementChild!.getBoundingClientRect().right),
    )
    const body = document.querySelector('.ant-drawer-body') as HTMLElement
    return {
      rowCount: rows.length,
      uniqueRightEdges: new Set(rightEdges).size,
      overflow: body.scrollWidth - body.clientWidth,
    }
  })
  expect(themeLayout.rowCount, '主题编辑器使用紧凑字段行').toBeGreaterThanOrEqual(7)
  expect(themeLayout.uniqueRightEdges, '主题设置控件右边缘对齐').toBe(1)
  expect(themeLayout.overflow, '主题设置无横向溢出').toBeLessThanOrEqual(1)
  await page.getByTestId('theme-font-size').fill('15')
  await expect(page.getByTestId('theme-json')).toContainText('"fontSize": 15')
  await expect
    .poll(() =>
      page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--fs-base').trim(),
      ),
    )
    .toBe('15px')
  await expect
    .poll(() =>
      page.evaluate(() =>
        getComputedStyle(document.querySelector('.ant-app')!)
          .getPropertyValue('--ant-font-size')
          .trim(),
      ),
    )
    .toBe('15px')

  await page.getByTestId('theme-border-radius').fill('8')
  await expect(page.getByTestId('theme-json')).toContainText('"borderRadius": 8')
  await expect
    .poll(() =>
      page.evaluate(() =>
        getComputedStyle(document.querySelector('.ant-app')!)
          .getPropertyValue('--ant-border-radius')
          .trim(),
      ),
    )
    .toBe('8px')

  await page.getByTestId('theme-wireframe').click()
  await expect(page.getByTestId('theme-json')).toContainText('"wireframe": true')

  const persisted = await page.evaluate(() => localStorage.getItem('colax.manager.theme.v3'))
  expect(persisted).toContain('"fontSize":15')
  expect(persisted).toContain('"wireframe":true')

  await page.getByTestId('theme-reset').click()
  await page.getByRole('button', { name: '恢复', exact: true }).click()
  await expect(page.getByTestId('theme-json')).toContainText('"fontSize": 13')
  await expect(page.getByTestId('theme-json')).toContainText('"wireframe": false')
  await expect
    .poll(() =>
      page.evaluate(() =>
        getComputedStyle(document.querySelector('.ant-app')!)
          .getPropertyValue('--ant-font-size')
          .trim(),
      ),
    )
    .toBe('13px')

  await page.getByTestId('theme-back').click()
  await expect(page.getByTestId('settings-theme-option')).toBeVisible()
})

test('设计工程令牌、按压反馈与 reduced-motion 降级生效', async ({ page }) => {
  await page.goto('/')
  const loginButton = page.getByRole('button', { name: '登录', exact: true })
  await expect(loginButton).toBeVisible()

  const loginMotion = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement)
    const card = document.querySelector('.ant-card')
    return {
      easeOut: root.getPropertyValue('--ease-out').trim(),
      durFast: root.getPropertyValue('--dur-fast').trim(),
      cardAnimation: card === null ? '' : getComputedStyle(card).animationName,
    }
  })
  expect(loginMotion.easeOut, '使用命名的强 ease-out 曲线').toBe('cubic-bezier(0.23, 1, 0.32, 1)')
  expect(loginMotion.durFast).toBe('120ms')
  expect(loginMotion.cardAnimation, '登录卡片应有入场动效').not.toBe('none')

  const box = await loginButton.boundingBox()
  expect(box, '登录按钮应可见').not.toBeNull()
  if (box !== null) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await expect
      .poll(() => loginButton.evaluate((el) => getComputedStyle(el).transform))
      .toMatch(/matrix\(0\.97/)
    await page.mouse.up()
  }

  await page.locator('#manager-email').fill(ADMIN_EMAIL)
  await page.locator('#manager-password').fill(ADMIN_PASSWORD)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page.getByTestId('primary-nav-home')).toBeVisible()

  const pageEnter = await page.getByTestId('page-view').evaluate((el) => ({
    name: getComputedStyle(el).animationName,
    duration: getComputedStyle(el).animationDuration,
  }))
  expect(pageEnter.name, '路由切换应有淡入').not.toBe('none')
  expect(pageEnter.duration).not.toBe('0s')

  await page.getByTestId('account-menu').click()
  await page.getByTestId('settings-theme-option').click()
  await expect(page.getByTestId('settings-view')).toHaveAttribute('data-direction', 'forward')
  await page.getByTestId('theme-back').click()
  await expect(page.getByTestId('settings-view')).toHaveAttribute('data-direction', 'back')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('settings-theme-option')).toBeHidden()

  await page.emulateMedia({ reducedMotion: 'reduce' })
  const toggle = page.getByTestId('sidebar-toggle')
  await expect(toggle).toBeVisible()
  const toggleBox = await toggle.boundingBox()
  expect(toggleBox).not.toBeNull()
  if (toggleBox !== null) {
    await page.mouse.move(toggleBox.x + toggleBox.width / 2, toggleBox.y + toggleBox.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(180)
    const transform = await toggle.evaluate((el) => getComputedStyle(el).transform)
    expect(transform, 'reduced-motion 下不应保留按压缩放').toBe('none')
    await page.mouse.up()
  }
})

test('弹框与抽屉统一圆角描边、模糊遮罩和操作区布局', async ({ page }) => {
  await page.goto('/')
  await page.locator('#manager-email').fill(ADMIN_EMAIL)
  await page.locator('#manager-password').fill(ADMIN_PASSWORD)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page.getByTestId('primary-nav-home')).toBeVisible()

  await page.getByTestId('account-menu').click()
  const drawer = page.locator('.ant-drawer-section')
  await expect(drawer).toBeVisible()
  const drawerStyle = await page.evaluate(() => {
    const section = document.querySelector('.ant-drawer-section')!
    const header = document.querySelector('.ant-drawer-header')!
    const body = document.querySelector('.ant-drawer-body')!
    const close = document.querySelector('.ant-drawer-close')!
    const mask = document.querySelector('.ant-drawer-mask')!
    const sectionStyle = getComputedStyle(section)
    return {
      radius: sectionStyle.borderRadius,
      borderWidth: sectionStyle.borderTopWidth,
      shadow: sectionStyle.boxShadow,
      headerBorder: getComputedStyle(header).borderBottomWidth,
      bodyPadding: getComputedStyle(body).padding,
      closeRadius: getComputedStyle(close).borderRadius,
      maskFilter: getComputedStyle(mask).backdropFilter,
    }
  })
  expect(drawerStyle.radius, '抽屉面板圆角').toBe('16px')
  expect(drawerStyle.borderWidth, '抽屉面板描边').toBe('1px')
  expect(drawerStyle.shadow, '抽屉面板浮层阴影').not.toBe('none')
  expect(drawerStyle.headerBorder, '抽屉头部与正文分隔').toBe('1px')
  expect(drawerStyle.bodyPadding, '抽屉正文留白').toBe('20px 24px')
  expect(drawerStyle.closeRadius, '抽屉关闭按钮圆形热区').toBe('999px')
  expect(drawerStyle.maskFilter, '抽屉遮罩使用模糊材质').toContain('blur(12px)')

  await page.getByRole('button', { name: '退出登录', exact: true }).click()
  const modal = page.locator('.ant-modal-container')
  await expect(modal).toBeVisible()
  const modalStyle = await page.evaluate(() => {
    const container = document.querySelector('.ant-modal-container')!
    const title = document.querySelector('.ant-modal-title')!
    const body = document.querySelector('.ant-modal-body')!
    const footer = document.querySelector('.ant-modal-footer')!
    const close = document.querySelector('.ant-modal-close')!
    const mask = document.querySelector('.ant-modal-mask')!
    const containerStyle = getComputedStyle(container)
    const footerStyle = getComputedStyle(footer)
    return {
      radius: containerStyle.borderRadius,
      borderWidth: containerStyle.borderTopWidth,
      shadow: containerStyle.boxShadow,
      padding: containerStyle.padding,
      titleSize: getComputedStyle(title).fontSize,
      titleWeight: getComputedStyle(title).fontWeight,
      bodyPadding: getComputedStyle(body).padding,
      footerDisplay: footerStyle.display,
      footerJustify: footerStyle.justifyContent,
      footerBorder: footerStyle.borderTopWidth,
      closeRadius: getComputedStyle(close).borderRadius,
      maskFilter: getComputedStyle(mask).backdropFilter,
    }
  })
  expect(modalStyle.radius, '弹框圆角').toBe('16px')
  expect(modalStyle.borderWidth, '弹框描边').toBe('1px')
  expect(modalStyle.shadow, '弹框浮层阴影').not.toBe('none')
  expect(modalStyle.padding, '弹框容器无默认内边距').toBe('0px')
  expect(modalStyle.titleSize, '弹框标题字号').toBe('16px')
  expect(modalStyle.titleWeight, '弹框标题字重').toBe('600')
  expect(modalStyle.bodyPadding, '弹框正文留白').toBe('16px 24px 20px')
  expect(modalStyle.footerDisplay, '弹框底部操作区弹性布局').toBe('flex')
  expect(modalStyle.footerJustify, '弹框操作区右对齐').toMatch(/^(flex-end|flow-end|end)$/)
  expect(modalStyle.footerBorder, '弹框底部操作区分隔线').toBe('1px')
  expect(modalStyle.closeRadius, '弹框关闭按钮圆形热区').toBe('999px')
  expect(modalStyle.maskFilter, '弹框遮罩使用模糊材质').toContain('blur(12px)')

  await page.getByRole('button', { name: '取消', exact: true }).click()
  await expect(modal).toBeHidden()
})

test('列表页滚动时搜索、表头与分页固定在同一屏内', async ({ page, request }) => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  const login = await request.post(`${API_URL}/manager/auth/login`, {
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  })
  expect(login.ok(), '管理端 API 登录失败').toBe(true)
  const loginBody = (await login.json()) as { tokens: { accessToken: string } }
  const authHeaders = { Authorization: `Bearer ${loginBody.tokens.accessToken}` }
  const createdIds: string[] = []
  try {
    for (let index = 0; index < 24; index += 1) {
      const response = await request.post(`${API_URL}/manager/hola/operators`, {
        headers: authHeaders,
        data: {
          code: `ui_scroll_${suffix.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${index}`,
          name: `滚动测试运营商 ${index}`,
        },
      })
      expect(response.status(), '创建滚动测试运营商').toBe(201)
      const body = (await response.json()) as { operator: { id: string } }
      createdIds.push(body.operator.id)
    }

    await page.goto('/')
    await page.locator('#manager-email').fill(ADMIN_EMAIL)
    await page.locator('#manager-password').fill(ADMIN_PASSWORD)
    await page.getByRole('button', { name: '登录', exact: true }).click()
    await expect(page.getByTestId('primary-nav-home')).toBeVisible()
    await page.goto('/hola/operators?status=all')
    await expect(page.getByTestId('operator-create')).toBeVisible()
    await expect(page.locator('.ant-table-body')).toBeVisible()

    const layout = await page.evaluate(() => {
      const main = document.querySelector('main')!
      const body = document.querySelector('.ant-table-body')!
      const header = document.querySelector('.ant-table-header')!
      const pagination = document.querySelector('.ant-table-pagination')!
      const search = document.querySelector('#operator-search')!
      const rect = (el: Element): { top: number; bottom: number } => {
        const box = el.getBoundingClientRect()
        return { top: Math.round(box.top), bottom: Math.round(box.bottom) }
      }
      return {
        viewportHeight: window.innerHeight,
        mainOverflowY: getComputedStyle(main).overflowY,
        mainScrollTop: main.scrollTop,
        bodyOverflowY: getComputedStyle(body).overflowY,
        bodyScrollable: body.scrollHeight > body.clientHeight,
        headerStyle: { position: getComputedStyle(header).position },
        search: rect(search),
        header: rect(header),
        body: rect(body),
        pagination: rect(pagination),
      }
    })
    expect(layout.mainOverflowY, '列表页主容器不再整体滚动').toBe('hidden')
    expect(layout.bodyOverflowY, '仅表格正文区域承担纵向滚动').toBe('auto')
    expect(layout.bodyScrollable, '测试数据应让表格正文产生滚动').toBe(true)
    expect(layout.search.top).toBeGreaterThanOrEqual(0)
    expect(layout.search.bottom).toBeLessThanOrEqual(layout.viewportHeight)
    expect(layout.header.top).toBeGreaterThanOrEqual(0)
    expect(layout.header.bottom).toBeLessThanOrEqual(layout.viewportHeight)
    expect(layout.pagination.top).toBeGreaterThanOrEqual(0)
    expect(layout.pagination.bottom, '分页条应固定在一屏内').toBeLessThanOrEqual(
      layout.viewportHeight,
    )

    await page.locator('.ant-table-body').evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
    await page.waitForTimeout(120)
    const afterScroll = await page.evaluate(() => {
      const main = document.querySelector('main')!
      const header = document.querySelector('.ant-table-header')!
      const pagination = document.querySelector('.ant-table-pagination')!
      const search = document.querySelector('#operator-search')!
      const rect = (el: Element): { top: number; bottom: number } => {
        const box = el.getBoundingClientRect()
        return { top: Math.round(box.top), bottom: Math.round(box.bottom) }
      }
      return {
        bodyScrollTop: document.querySelector('.ant-table-body')!.scrollTop,
        mainScrollTop: main.scrollTop,
        search: rect(search),
        header: rect(header),
        pagination: rect(pagination),
      }
    })
    expect(afterScroll.bodyScrollTop, '表格正文已滚动').toBeGreaterThan(0)
    expect(afterScroll.mainScrollTop, '页面容器保持不动').toBe(0)
    expect(afterScroll.search).toEqual(layout.search)
    expect(afterScroll.header).toEqual(layout.header)
    expect(afterScroll.pagination).toEqual(layout.pagination)
  } finally {
    for (const id of createdIds) {
      await request.delete(`${API_URL}/manager/hola/operators/${encodeURIComponent(id)}`, {
        headers: authHeaders,
      })
    }
  }
})

test('移动端会话日志筛选紧凑等宽且顶部 Tab 无滚动条', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.locator('#manager-email').fill(ADMIN_EMAIL)
  await page.locator('#manager-password').fill(ADMIN_PASSWORD)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page.getByTestId('primary-nav-home')).toBeVisible()
  await page.goto('/hola/sessions/logs?searchField=all')
  const filterToggle = page.getByTestId('toolbar-filter-toggle')
  await expect(filterToggle).toBeVisible()
  await expect(filterToggle).toContainText('筛选')
  await expect(page.locator('#session-log-search')).toBeHidden()
  const collapsedBodyHeight = await page
    .locator('.ant-table-body')
    .evaluate((el) => Math.round(el.getBoundingClientRect().height))
  expect(collapsedBodyHeight, '折叠筛选后移动端结果区更大').toBeGreaterThanOrEqual(430)
  await filterToggle.click()
  await expect(page.locator('#session-log-search')).toBeVisible()
  await expect(page.locator('.ant-table-body')).toBeVisible()

  const mobile = await page.evaluate(() => {
    const filters = document.querySelector(
      '[data-table-page] > [class*="toolbar"] > [class*="filters"]',
    ) as HTMLElement
    const actions = document.querySelector(
      '[data-table-page] > [class*="toolbar"] > [class*="actions"]',
    ) as HTMLElement
    const toggle = document.querySelector('[data-testid="toolbar-filter-toggle"]') as HTMLElement
    const primary = document.querySelector('[class*="mobilePrimary"]') as HTMLElement
    const subNav = document.querySelector('[class*="mobileSubNav"]') as HTMLElement
    const rect = (el: Element): { width: number; height: number; top: number; bottom: number } => {
      const box = el.getBoundingClientRect()
      return {
        width: Math.round(box.width),
        height: Math.round(box.height),
        top: Math.round(box.top),
        bottom: Math.round(box.bottom),
      }
    }
    const filtersRect = rect(filters)
    const pageHead = document.querySelector('[class*="pageHead"]') as HTMLElement
    const subtitle = document.querySelector('[class*="pageSubtitle"]') as HTMLElement | null
    const paginationTotal = document.querySelector(
      '.ant-table-pagination .ant-pagination-total-text',
    ) as HTMLElement | null
    return {
      viewportWidth: window.innerWidth,
      documentScrollWidth: document.documentElement.scrollWidth,
      filtersWidth: filtersRect.width,
      controls: Array.from(filters.children).map((el) => rect(el)),
      action: rect(actions.firstElementChild!),
      toggle: rect(toggle),
      pageHead: rect(pageHead),
      subtitleDisplay: subtitle === null ? 'none' : getComputedStyle(subtitle).display,
      tableBodyHeight: rect(document.querySelector('.ant-table-body') as HTMLElement).height,
      paginationBottom: rect(document.querySelector('.ant-table-pagination') as HTMLElement).bottom,
      paginationTotalDisplay:
        paginationTotal === null ? 'none' : getComputedStyle(paginationTotal).display,
      paginationButtons: Array.from(
        document.querySelectorAll(
          '.ant-table-pagination .ant-pagination-prev, .ant-table-pagination .ant-pagination-item, .ant-table-pagination .ant-pagination-next',
        ),
      ).map((el) => rect(el)),
      primary: {
        scrollWidth: primary.scrollWidth,
        clientWidth: primary.clientWidth,
        scrollbarWidth: getComputedStyle(primary).scrollbarWidth,
        overflowY: getComputedStyle(primary).overflowY,
      },
      subNav: {
        scrollWidth: subNav.scrollWidth,
        clientWidth: subNav.clientWidth,
        scrollbarWidth: getComputedStyle(subNav).scrollbarWidth,
        overflowY: getComputedStyle(subNav).overflowY,
        tabs: Array.from(subNav.querySelectorAll('.ant-menu-submenu'))
          .map((el) => rect(el))
          .filter((tab) => tab.width > 0 && tab.height > 0),
      },
    }
  })

  expect(mobile.documentScrollWidth, '移动端页面不应出现横向滚动').toBeLessThanOrEqual(
    mobile.viewportWidth,
  )
  expect(mobile.controls.length, '筛选栏控件数量').toBe(4)
  expect(new Set(mobile.controls.map((control) => control.width)).size, '两列等宽网格').toBe(1)
  expect(mobile.controls[0]?.width, '移动端筛选控件按两列等分').toBeLessThan(mobile.filtersWidth)
  expect(new Set(mobile.controls.map((control) => control.height)), '筛选控件统一高度').toEqual(
    new Set([36]),
  )
  expect(mobile.toggle.height, '筛选切换按钮与操作按钮等高').toBe(36)
  expect(mobile.action.height).toBe(36)
  expect(mobile.toggle.width + mobile.action.width, '切换与操作按钮同行紧凑排布').toBeLessThan(
    mobile.filtersWidth,
  )

  expect(mobile.pageHead.height, '移动端标题区更紧凑').toBeLessThanOrEqual(46)
  expect(mobile.subtitleDisplay, '移动端隐藏副标题释放表格空间').toBe('none')
  expect(mobile.tableBodyHeight, '移动端表格正文保留足够结果区').toBeGreaterThanOrEqual(300)
  expect(mobile.paginationTotalDisplay, '移动端分页不重复展示总条数').toBe('none')
  expect(mobile.paginationButtons.length).toBeGreaterThan(1)
  expect(new Set(mobile.paginationButtons.map((button) => button.width))).toEqual(new Set([36]))
  expect(new Set(mobile.paginationButtons.map((button) => button.height))).toEqual(new Set([36]))
  expect(new Set(mobile.paginationButtons.map((button) => button.top)).size).toBe(1)
  expect(mobile.paginationBottom).toBeLessThanOrEqual(844)

  expect(mobile.primary.scrollbarWidth, '一级导航隐藏滚动条').toBe('none')
  expect(mobile.primary.overflowY).toBe('hidden')
  expect(mobile.primary.scrollWidth).toBeLessThanOrEqual(mobile.primary.clientWidth)
  expect(mobile.subNav.scrollbarWidth, '二级 Tab 隐藏滚动条').toBe('none')
  expect(mobile.subNav.overflowY).toBe('hidden')
  expect(mobile.subNav.scrollWidth).toBeLessThanOrEqual(mobile.subNav.clientWidth)
  expect(new Set(mobile.subNav.tabs.map((tab) => tab.width)).size, '顶部 Tab 均分宽度').toBe(1)

  await page.goto('/permissions?tab=roles')
  await expect(page.locator('.ant-tabs')).toHaveCount(0)
  const permissionSubNav = page.locator('[class*="mobileSubNav"]')
  await expect(permissionSubNav).toBeVisible()
  await permissionSubNav.getByRole('menuitem', { name: /管理员账号/ }).click()
  await expect(page).toHaveURL(/\/permissions\?tab=managers$/)
  await expect(permissionSubNav.locator('.ant-menu-item-selected')).toContainText('管理员账号')
})

test('PC 端会话日志搜索与刷新单行对齐且不换行', async ({ page }) => {
  await page.setViewportSize({ width: 1152, height: 800 })
  await page.goto('/')
  await page.locator('#manager-email').fill(ADMIN_EMAIL)
  await page.locator('#manager-password').fill(ADMIN_PASSWORD)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page.getByTestId('primary-nav-home')).toBeVisible()
  await page.goto('/hola/sessions/logs?searchField=all')
  await expect(page.locator('#session-log-search')).toBeVisible()

  const desktop = await page.evaluate(() => {
    const rect = (el: Element): { top: number; bottom: number; width: number; height: number } => {
      const box = el.getBoundingClientRect()
      return {
        top: Math.round(box.top),
        bottom: Math.round(box.bottom),
        width: Math.round(box.width),
        height: Math.round(box.height),
      }
    }
    const toolbar = document.querySelector('[data-table-page] > [class*="toolbar"]') as HTMLElement
    const filters = toolbar.querySelector('[class*="filters"]') as HTMLElement
    const actions = toolbar.querySelector('[class*="actions"]') as HTMLElement
    const controls = Array.from(filters.children).map((el) => rect(el))
    const paginationButtons = Array.from(
      document.querySelectorAll(
        '.ant-table-pagination .ant-pagination-prev, .ant-table-pagination .ant-pagination-item, .ant-table-pagination .ant-pagination-next',
      ),
    ).map((el) => rect(el))
    return {
      toolbar: rect(toolbar),
      actionButton: rect(actions.firstElementChild as HTMLElement),
      controls,
      controlsTop: new Set(controls.map((control) => control.top)).size,
      controlsHeight: new Set(controls.map((control) => control.height)).size,
      paginationButtons,
      pageHead: rect(document.querySelector('[class*="pageHead"]') as HTMLElement),
      tableBody: rect(document.querySelector('.ant-table-body') as HTMLElement),
    }
  })
  expect(desktop.toolbar.height, 'PC 工具栏应保持单行').toBeLessThanOrEqual(70)
  expect(desktop.controlsTop, '搜索筛选控件顶部对齐').toBe(1)
  expect(desktop.controlsHeight, '搜索筛选控件统一高度').toBe(1)
  expect(desktop.controls.every((control) => control.height === 36)).toBe(true)
  expect(desktop.actionButton.height).toBe(36)
  expect(desktop.actionButton.top).toBe(desktop.controls[0]?.top)
  expect(desktop.actionButton.bottom).toBe(desktop.controls[0]?.bottom)
  expect(desktop.pageHead.height, 'PC 标题区保持紧凑').toBeLessThanOrEqual(70)
  expect(desktop.tableBody.height, 'PC 数据区面积充足').toBeGreaterThanOrEqual(300)
  expect(new Set(desktop.paginationButtons.map((button) => button.width))).toEqual(new Set([32]))
  expect(new Set(desktop.paginationButtons.map((button) => button.height))).toEqual(new Set([32]))
  expect(new Set(desktop.paginationButtons.map((button) => button.top)).size).toBe(1)
})

test('可访问性与移动端固定操作列：标题层级、控件命名、跳过导航与行操作可达', async ({ page }) => {
  await page.goto('/')
  await page.locator('#manager-email').fill(ADMIN_EMAIL)
  await page.locator('#manager-password').fill(ADMIN_PASSWORD)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page.getByTestId('primary-nav-home')).toBeVisible()
  const homeLayout = await page.evaluate(() => {
    const head = document.querySelector('[class*="pageHead"]') as HTMLElement
    const page = document.querySelector('[data-profile-page]') as HTMLElement
    const card = document.querySelector('[data-profile-page] .ant-card') as HTMLElement
    const title = card.querySelector('h2') as HTMLElement
    const body = card.querySelector('[class*="panelBody"]') as HTMLElement
    const desc = card.querySelector('.ant-descriptions') as HTMLElement
    const headRect = head.getBoundingClientRect()
    const pageRect = page.getBoundingClientRect()
    const cardRect = card.getBoundingClientRect()
    const descRect = desc.getBoundingClientRect()
    return {
      headLeft: Math.round(headRect.left),
      pageLeft: Math.round(pageRect.left),
      pageWidth: Math.round(pageRect.width),
      sectionTitleSize: parseFloat(getComputedStyle(title).fontSize),
      bodyPaddingLeft: parseFloat(getComputedStyle(body).paddingLeft),
      descOffset: Math.round(descRect.left - cardRect.left),
      overflowX: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }
  })
  expect(homeLayout.overflowX, '首页无横向溢出').toBeLessThanOrEqual(homeLayout.innerWidth)
  expect(homeLayout.pageWidth, '首页阅读宽度收敛到 960px').toBeLessThanOrEqual(960)
  expect(homeLayout.headLeft, '页面头与首页卡片同轴对齐').toBe(homeLayout.pageLeft)
  expect(homeLayout.sectionTitleSize, '分区标题保持 16px 紧凑字号').toBe(16)
  expect(homeLayout.bodyPaddingLeft, '卡片内容保留 20px 内边距').toBe(20)
  expect(homeLayout.descOffset, '描述内容相对卡片有内边距，不贴边').toBeGreaterThanOrEqual(20)

  await page.goto('/hola/sessions/logs?searchField=all')
  await expect(page.locator('#session-log-search')).toBeVisible()

  const desktopA11y = await page.evaluate(() => {
    const isVisible = (el: Element): boolean => {
      const rect = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        style.visibility !== 'hidden' &&
        style.display !== 'none'
      )
    }
    const main = document.querySelector('main')!
    const controls = Array.from(main.querySelectorAll('input, select, textarea, [role="combobox"]'))
      .filter(isVisible)
      .filter((el) => !(el as HTMLInputElement).type || (el as HTMLInputElement).type !== 'hidden')
    const unnamed = controls.filter((el) => {
      const aria = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')
      const id = el.id
      const label = id !== '' ? document.querySelector(`label[for="${id}"]`) : null
      return aria === null && label === null
    })
    const skip = document.querySelector('a[href="#manager-main-content"]') as HTMLElement | null
    skip?.focus()
    return {
      title: document.title,
      h1: main.querySelectorAll('h1').length,
      h5: main.querySelectorAll('h5').length,
      h2: main.querySelectorAll('h2').length,
      unnamedControls: unnamed.map((el) => `${el.tagName}.${el.className}`),
      skipVisible: skip !== null && getComputedStyle(skip).transform === 'matrix(1, 0, 0, 1, 0, 0)',
      hasMainTarget: document.getElementById('manager-main-content') !== null,
    }
  })
  expect(desktopA11y.title, '路由同步 document.title').toContain('会话日志')
  expect(desktopA11y.h1, '页面仅一个 h1').toBe(1)
  expect(desktopA11y.h5, '页面不再使用跳级 h5 分区标题').toBe(0)
  expect(desktopA11y.h2, '分区标题使用 h2').toBeGreaterThan(0)
  expect(desktopA11y.unnamedControls, '所有可见搜索/筛选控件均有可访问名称').toEqual([])
  expect(desktopA11y.hasMainTarget, '主内容可被 skip link 定位').toBe(true)

  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  const filterToggle = page.getByTestId('toolbar-filter-toggle')
  await expect(filterToggle).toBeVisible()
  await filterToggle.click()
  await expect(page.locator('#session-log-search')).toBeVisible()
  const row = page.locator('.ant-table-tbody .ant-table-row').first()
  await expect(row).toBeVisible()
  const mobileActions = await page.evaluate(() => {
    const rowEl = document.querySelector('.ant-table-tbody .ant-table-row')!
    const buttons = Array.from(rowEl.querySelectorAll('button')).filter((btn) => {
      const rect = btn.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    })
    return {
      actionButtons: buttons.map((btn) => {
        const rect = btn.getBoundingClientRect()
        return {
          label: btn.getAttribute('aria-label') ?? btn.textContent?.trim() ?? '',
          top: Math.round(rect.top),
          right: Math.round(rect.right),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        }
      }),
      viewportWidth: window.innerWidth,
      scrollLeft: document.querySelector('.ant-table-body')?.scrollLeft ?? -1,
    }
  })
  expect(mobileActions.scrollLeft, '移动端初始未横向滚动时操作列已可见').toBe(0)
  expect(mobileActions.actionButtons.length, '行操作按钮存在').toBeGreaterThanOrEqual(2)
  for (const button of mobileActions.actionButtons) {
    expect(button.right, `${button.label} 应在视口内`).toBeLessThanOrEqual(
      mobileActions.viewportWidth,
    )
    expect(button.height, `${button.label} 触控高度 >= 36px`).toBeGreaterThanOrEqual(36)
    expect(button.width, `${button.label} 触控宽度 >= 36px`).toBeGreaterThanOrEqual(36)
  }

  const tagFontSize = await page.evaluate(() => {
    const tag = document.querySelector('.ant-tag')
    return tag === null ? 12 : parseFloat(getComputedStyle(tag).fontSize)
  })
  expect(tagFontSize, 'Tag 字号不低于 12px').toBeGreaterThanOrEqual(12)

  const headerDivider = await page.evaluate(() => {
    const th = document.querySelector('.ant-table-thead th')
    return th === null ? null : getComputedStyle(th, '::before').display
  })
  expect(headerDivider, '表格表头不显示竖向分隔线').toBe('none')

  // 平板：看板表格适配内容宽度，不产生横向页面溢出。
  await page.setViewportSize({ width: 820, height: 1180 })
  await page.goto('/hola/sessions/dashboard?granularity=day')
  await expect(page.locator('.ant-table-tbody .ant-table-row').first()).toBeVisible()
  const tabletLayout = await page.evaluate(() => {
    const table = document.querySelector('.ant-table') as HTMLElement
    const wrapper = document.querySelector('.ant-table-wrapper') as HTMLElement
    const grid = document.querySelector(
      '[data-testid="page-view"] [class*="metricGrid"]',
    ) as HTMLElement
    const tableRect = table.getBoundingClientRect()
    const wrapperRect = wrapper.getBoundingClientRect()
    return {
      docWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      tableRight: Math.round(tableRect.right),
      wrapperRight: Math.round(wrapperRect.right),
      gridColumns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
    }
  })
  expect(tabletLayout.docWidth, '平板看板无横向溢出').toBeLessThanOrEqual(tabletLayout.innerWidth)
  expect(tabletLayout.tableRight, '平板看板表格不超出卡片').toBeLessThanOrEqual(
    tabletLayout.wrapperRight,
  )
  expect(tabletLayout.gridColumns, '平板指标卡保持双列').toBe(2)

  // 手机：设置抽屉为贴合底部的面板；看板指标保持双列且隐藏被截断的提示语。
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await page.getByTestId('account-menu').click()
  await expect(page.getByTestId('settings-view')).toBeVisible()
  await page.waitForTimeout(400)
  const mobileSheet = await page.evaluate(() => {
    const section = document.querySelector('.ant-drawer-section') as HTMLElement
    const rect = section.getBoundingClientRect()
    return {
      top: Math.round(rect.top),
      bottom: Math.round(rect.bottom),
      width: Math.round(rect.width),
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
    }
  })
  expect(mobileSheet.top, '移动端设置面板不超出视口顶部').toBeGreaterThanOrEqual(0)
  expect(mobileSheet.bottom, '移动端设置面板贴合视口底部').toBeLessThanOrEqual(
    mobileSheet.innerHeight,
  )
  expect(mobileSheet.bottom, '移动端设置面板贴近底部安全间距').toBeGreaterThanOrEqual(
    mobileSheet.innerHeight - 24,
  )
  expect(mobileSheet.width, '移动端设置面板接近满宽').toBeGreaterThanOrEqual(
    mobileSheet.innerWidth - 24,
  )
  await page.keyboard.press('Escape')
  await page.goto('/hola/sessions/dashboard?granularity=day')
  await expect(page.locator('.ant-table-tbody .ant-table-row').first()).toBeVisible()
  const mobileDashboard = await page.evaluate(() => {
    const grid = document.querySelector(
      '[data-testid="page-view"] [class*="metricGrid"]',
    ) as HTMLElement
    const hint = document.querySelector('[class*="metricHint"]') as HTMLElement
    const cards = Array.from(document.querySelectorAll('[class*="metricCard"]')).map((el) => {
      const rect = el.getBoundingClientRect()
      return { top: Math.round(rect.top), height: Math.round(rect.height) }
    })
    return {
      columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
      hintDisplay: getComputedStyle(hint).display,
      sameRow: cards.length === 2 && cards[0]?.top === cards[1]?.top,
      docWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }
  })
  expect(mobileDashboard.columns, '手机看板指标卡保持双列').toBe(2)
  expect(mobileDashboard.sameRow, '手机两张指标卡同排对齐').toBe(true)
  expect(mobileDashboard.hintDisplay, '手机隐藏易被截断的指标提示语').toBe('none')
  expect(mobileDashboard.docWidth, '手机看板无横向溢出').toBeLessThanOrEqual(
    mobileDashboard.innerWidth,
  )

  // 新建角色弹窗：复选框与首行文字对齐，即使文案换行也不被拉到中间。
  await page.goto('/permissions?tab=roles')
  await page.getByRole('button', { name: /新建角色/ }).click()
  const roleDialog = page.getByRole('dialog')
  await expect(roleDialog).toContainText('新建角色')
  const checkboxAlign = await page.evaluate(() =>
    Array.from(document.querySelectorAll('.ant-checkbox-wrapper')).map((wrapper) => {
      const box = wrapper.querySelector('.ant-checkbox')!.getBoundingClientRect()
      const text = wrapper.querySelector('span:last-child')!.getBoundingClientRect()
      return { delta: Math.round(box.top - text.top), height: Math.round(text.height) }
    }),
  )
  expect(checkboxAlign.length, '共渲染 16 个权限复选框').toBeGreaterThanOrEqual(16)
  for (const entry of checkboxAlign) {
    expect(Math.abs(entry.delta), '复选框与首行文字居中对齐').toBeLessThanOrEqual(3)
  }
  expect(
    checkboxAlign.some((entry) => entry.height > 30),
    '多行权限文案仍保持首行对齐',
  ).toBe(true)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)

  // 会话详情：核心数字条与时间字段不折行，弹窗不超出手机视口。
  await page.goto('/hola/sessions/logs?searchField=all')
  await expect(page.locator('.ant-table-tbody .ant-table-row').first()).toBeVisible()
  await page.getByTestId('session-log-detail').first().click()
  const detail = page.getByTestId('manager-session-detail')
  await expect(detail).toContainText('事件总数')
  await expect(detail).toContainText('上传文件')
  const detailLayout = await page.evaluate(() => {
    const modal = document.querySelector('.ant-modal-container') as HTMLElement
    const rect = modal.getBoundingClientRect()
    const timeSpans = Array.from(
      document.querySelectorAll('[data-testid="manager-session-detail"] [class*="time"]'),
    )
    const timeLines = timeSpans.map((span) => {
      const range = document.createRange()
      range.selectNodeContents(span)
      return range.getClientRects().length
    })
    return {
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      innerWidth: window.innerWidth,
      docWidth: document.documentElement.scrollWidth,
      timeLines,
    }
  })
  expect(detailLayout.left, '详情弹窗不超出视口左侧').toBeGreaterThanOrEqual(0)
  expect(detailLayout.right, '详情弹窗不超出视口右侧').toBeLessThanOrEqual(detailLayout.innerWidth)
  expect(detailLayout.docWidth, '详情弹窗不引起页面横向滚动').toBeLessThanOrEqual(
    detailLayout.innerWidth,
  )
  expect(detailLayout.timeLines.length, '时间字段均已渲染').toBeGreaterThanOrEqual(3)
  expect(new Set(detailLayout.timeLines), '时间字段保持单行不折行').toEqual(new Set([1]))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)

  // 会话预览：元信息可换行但不拆词、不溢出气泡宽度。
  await page.getByTestId('session-log-preview').first().click()
  await expect(page.getByTestId('preview-message').first()).toBeVisible()
  const previewMeta = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[class*="previewMeta"]')).map((meta) => ({
      wrap: getComputedStyle(meta).flexWrap,
      innerOverflow: meta.scrollWidth - meta.clientWidth,
      childOverflow: Array.from(meta.children)
        .map((child) => child.scrollWidth - child.clientWidth)
        .filter((delta) => delta > 1).length,
    })),
  )
  expect(previewMeta.length, '会话预览渲染消息元信息').toBeGreaterThan(0)
  for (const meta of previewMeta) {
    expect(meta.wrap, '元信息允许整项换行').toBe('wrap')
    expect(meta.innerOverflow, '元信息不横向溢出').toBeLessThanOrEqual(1)
    expect(meta.childOverflow, '角色/模型/时间不拆词').toBe(0)
  }
})
