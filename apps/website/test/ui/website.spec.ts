/**
 * @name website.spec.ts
 * @description 官网 UI 自动化：场景切换、展示动画、双存储、下载入口与响应式无横向溢出。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { expect, test } from '@playwright/test'

test('首页展示 Hola 真实场景、能力、双模式与下载入口', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/Hola/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('工作台')
  await expect(page.getByTestId('capability-grid')).toBeVisible()
  await expect(page.getByTestId('storage-modes').getByRole('button')).toHaveCount(2)
  await expect(page.getByTestId('storage-mode-note')).toContainText('不进行自动迁移')
  await expect(page.getByTestId('workflow-steps').locator('li')).toHaveCount(4)
  await expect(page.getByTestId('download-options').locator('article')).toHaveCount(2)
  await expect(page.getByTestId('faq-list').locator('details')).toHaveCount(6)
  await expect(page.getByTestId('header-web-link')).toHaveAttribute('href', /^https:\/\//)
  await expect(page.getByTestId('header-hub-link')).toHaveAttribute(
    'href',
    'https://hub.colamuse.com',
  )
  await expect(page.getByTestId('header-github-link')).toHaveAttribute(
    'href',
    'https://github.com/colamate/colax',
  )
  await expect(page.getByTestId('download-github-link')).toHaveAttribute(
    'href',
    'https://github.com/colamate/colax',
  )
  await expect(page.getByTestId('download-release-link')).toHaveAttribute(
    'href',
    'https://github.com/colamate/colax/releases/latest',
  )
  await expect(
    page.getByTestId('download-options').locator('article').first().locator('a'),
  ).toHaveAttribute('href', 'https://github.com/colamate/colax/releases/latest')

  // 跳转链接默认收在视口外，避免在页面顶部露出一截。
  const skipBottom = await page.locator('a[href="#main"]').evaluate((el) => {
    return Math.round(el.getBoundingClientRect().bottom)
  })
  expect(skipBottom, 'skip link 默认隐藏').toBeLessThanOrEqual(0)

  // 首屏工作台动画会推进步骤。
  const workbench = page.getByTestId('hero-workbench')
  const initialStep = await workbench.getAttribute('data-step')
  await expect
    .poll(async () => workbench.getAttribute('data-step'), { timeout: 5000 })
    .not.toBe(initialStep)
})

test('真实场景可切换且工作过程随之更新', async ({ page }) => {
  await page.goto('/')
  const panel = page.getByTestId('scenario-panel')
  await expect(panel).toHaveAttribute('data-scenario', 'debug')
  await expect(panel).toContainText('先让过程有据可查')
  await expect(panel).toContainText('以前')

  const researchTab = page.getByRole('tab', { name: /资料研究/ })
  await researchTab.click()
  await expect(researchTab).toHaveAttribute('aria-selected', 'true')
  await expect(panel).toHaveAttribute('data-scenario', 'research')
  await expect(panel).toContainText('把散落的材料')
  await expect(panel).toContainText('Skills')

  await page.getByRole('tab', { name: /例程自动化/ }).click()
  await expect(panel).toHaveAttribute('data-scenario', 'routine')
  await expect(panel).toContainText('自动化')
})

test('双存储模式可切换，数据流向图随模式更新', async ({ page }) => {
  await page.goto('/')
  const modes = page.getByTestId('storage-modes')
  await expect(modes).toHaveAttribute('data-mode', 'local')
  await expect(page.getByTestId('storage-details')).toContainText('本机 SQLite')

  await modes.getByRole('button', { name: /云版本/ }).click()
  await expect(modes).toHaveAttribute('data-mode', 'cloud')
  await expect(page.getByTestId('storage-details')).toContainText('云端 MySQL')
  await expect(modes.locator('svg[role="img"]')).toHaveAttribute('aria-label', /云端 MySQL/)

  await modes.getByRole('button', { name: /本地版本/ }).click()
  await expect(modes).toHaveAttribute('data-mode', 'local')
  await expect(page.getByTestId('storage-details')).toContainText('本机 SQLite')
})

test('减少动效模式下首屏直接展示完成态', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByTestId('hero-workbench')).toHaveAttribute('data-step', '4')
  await page.waitForTimeout(1800)
  await expect(page.getByTestId('hero-workbench')).toHaveAttribute('data-step', '4')
})

test('响应式布局无横向溢出', async ({ page }) => {
  await page.goto('/')
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(1)
  await expect(page.getByRole('heading', { name: '从对话开始，在工作区里做完。' })).toBeVisible()
})
