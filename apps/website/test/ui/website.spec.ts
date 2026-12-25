/**
 * @name website.spec.ts
 * @description 官网 UI 自动化：能力展示、双模式、下载入口与响应式无横向溢出。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { expect, test } from '@playwright/test'

test('首页展示 Hola 能力、双模式与下载入口', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/Hola/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('工作台')
  await expect(page.getByTestId('capability-grid')).toBeVisible()
  await expect(page.getByTestId('storage-modes').locator('article')).toHaveCount(2)
  await expect(page.getByTestId('storage-mode-note')).toContainText('不进行自动迁移')
  await expect(page.getByTestId('workflow-steps').locator('li')).toHaveCount(4)
  await expect(page.getByTestId('download-options').locator('article')).toHaveCount(2)
  await expect(page.getByTestId('faq-list').locator('details')).toHaveCount(6)
  await expect(page.getByTestId('header-web-link')).toHaveAttribute('href', /^https:\/\//)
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
})

test('响应式布局无横向溢出', async ({ page }) => {
  await page.goto('/')
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(1)
  await expect(page.getByRole('heading', { name: '从一次对话，到完整的工作流。' })).toBeVisible()
})
