/**
 * @name desktop-runtime.spec.ts
 * @description 桌面端运行时模式选择 UI 自动化：模拟 Tauri 桥验证首次启动与本地运行时握手。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { expect, test } from '@playwright/test'

import { registerAccount } from '@test/ui/helpers/auth'

test('首次启动选择本地版本并写入运行时配置', async ({ page }) => {
  await page.addInitScript(() => {
    const internals = {
      invoke: async (command: string) => {
        if (command === 'start_local_runtime') {
          return { apiBase: 'http://127.0.0.1:41234' }
        }
        if (command === 'stop_local_runtime') return undefined
        throw new Error(`unknown command: ${command}`)
      },
    }
    Object.defineProperty(window, '__TAURI_INTERNALS__', { value: internals, configurable: true })
  })

  await page.goto('/')
  const setup = page.getByTestId('desktop-setup')
  await expect(setup).toBeVisible()

  await setup.getByRole('radio', { name: /本地版本/ }).click()
  await expect(setup.getByRole('radio', { name: /本地版本/ })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await setup.getByRole('button', { name: '进入 Hola' }).click()

  await expect(page.getByRole('heading', { name: '登录 Hola' })).toBeVisible()
  const saved = await page.evaluate(() =>
    JSON.parse(window.localStorage.getItem('colax.hola.runtime.v1') ?? '{}'),
  )
  expect(saved.initialized).toBe(true)
  expect(saved.mode).toBe('local')
  expect(saved.localApiBase).toBe('http://127.0.0.1:41234')

  // 重启后保持本地模式，直接启动运行时并进入登录页，不再出现首次选择页。
  await page.reload()
  await expect(page.getByTestId('desktop-setup')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '登录 Hola' })).toBeVisible()
})

test('首次启动选择云版本并保留云端地址', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, '__TAURI_INTERNALS__', {
      value: { invoke: async () => undefined },
      configurable: true,
    })
  })

  await page.goto('/')
  const setup = page.getByTestId('desktop-setup')
  await expect(setup).toBeVisible()
  await setup.getByLabel('云端服务器地址').fill('https://cloud.example.com/')
  await setup.getByRole('button', { name: '进入 Hola' }).click()

  await expect(page.getByRole('heading', { name: '登录 Hola' })).toBeVisible()
  const saved = await page.evaluate(() =>
    JSON.parse(window.localStorage.getItem('colax.hola.runtime.v1') ?? '{}'),
  )
  expect(saved.mode).toBe('cloud')
  expect(saved.cloudApiBase).toBe('https://cloud.example.com')
})

test('登录页服务器设置可校验并保存服务器地址', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, '__TAURI_INTERNALS__', {
      value: { invoke: async () => undefined },
      configurable: true,
    })
  })

  await page.goto('/')
  await page.getByRole('button', { name: '进入 Hola' }).click()
  await expect(page.getByRole('heading', { name: '登录 Hola' })).toBeVisible()

  await page.getByTestId('login-server-settings').click()
  await expect(page.getByTestId('login-card')).toHaveAttribute('data-flipped', 'true')
  await expect(page.getByTestId('login-card-flip')).toHaveAttribute('data-flipped', 'true')
  await expect(page.getByRole('heading', { name: '配置 Server 地址' })).toBeVisible()
  await expect(page.getByTestId('login-server-back')).toHaveAttribute('aria-hidden', 'false')

  const motion = await page.evaluate(() => {
    const stage = document.querySelector('[data-testid="login-card-stage"]')
    const flip = document.querySelector('[data-testid="login-card-flip"]')
    return {
      stageTransition: stage ? getComputedStyle(stage).transitionProperty : '',
      flipTransition: flip ? getComputedStyle(flip).transitionProperty : '',
    }
  })
  expect(motion.stageTransition).toContain('height')
  expect(motion.flipTransition).toContain('transform')

  const input = page.getByTestId('login-server-input')
  await input.fill('ftp://invalid.server')
  await page.getByTestId('login-server-save').click()
  await expect(page.getByText('请输入有效的服务器地址')).toBeVisible()

  await input.fill('https://hola.example.com/')
  await page.getByTestId('login-server-save').click()
  await expect(page.getByTestId('login-card')).toHaveAttribute('data-flipped', 'false')
  await expect(page.getByTestId('login-server-back')).toHaveAttribute('aria-hidden', 'true')
  const saved = await page.evaluate(() =>
    JSON.parse(window.localStorage.getItem('colax.hola.runtime.v1') ?? '{}'),
  )
  expect(saved.cloudApiBase).toBe('https://hola.example.com')
})

test('登录/注册切换通过高度过渡而不是直接抖动', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, '__TAURI_INTERNALS__', {
      value: { invoke: async () => undefined },
      configurable: true,
    })
  })

  await page.goto('/')
  await page.getByRole('button', { name: '进入 Hola' }).click()
  await expect(page.getByRole('heading', { name: '登录 Hola' })).toBeVisible()
  const stage = page.getByTestId('login-card-stage')
  const loginHeight = await stage.evaluate((element) => element.getBoundingClientRect().height)

  await page.getByRole('tab', { name: '注册' }).click()
  await expect(page.getByRole('heading', { name: '注册 Hola 账号' })).toBeVisible()
  await page.waitForTimeout(400)
  const registerHeight = await stage.evaluate((element) => element.getBoundingClientRect().height)
  expect(registerHeight).toBeGreaterThan(loginHeight)

  await page.getByRole('tab', { name: '登录' }).click()
  await page.waitForTimeout(400)
  const backHeight = await stage.evaluate((element) => element.getBoundingClientRect().height)
  expect(backHeight).toBeCloseTo(loginHeight, 1)
})

test('桌面云版本登录后可在关于设置查看并确认切换到本地版本', async ({ page, request }) => {
  const account = await registerAccount(request, 'desktop-mode')
  await page.addInitScript(() => {
    const internals = {
      invoke: async (command: string) => {
        if (command === 'start_local_runtime') {
          return { apiBase: 'http://127.0.0.1:3000' }
        }
        if (command === 'stop_local_runtime') return undefined
        throw new Error(`unknown command: ${command}`)
      },
    }
    Object.defineProperty(window, '__TAURI_INTERNALS__', { value: internals, configurable: true })
  })

  await page.goto('/')
  await page.getByRole('button', { name: '进入 Hola' }).click()
  await page.locator('#email').fill(account.email)
  await page.locator('#password').fill(account.password)
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await page.getByLabel('消息输入框').waitFor({ state: 'visible', timeout: 15_000 })

  await page.getByRole('button', { name: account.email }).click()
  await page.getByRole('menuitem', { name: '设置' }).click()
  await page.getByRole('button', { name: '关于' }).click()
  await expect(page.getByTestId('about-storage-mode')).toHaveText('云版本 · 云端 MySQL')

  await page.getByTestId('about-switch-mode').click()
  await expect(page.getByRole('heading', { name: '切换到本地版本？' })).toBeVisible()
  await page.getByRole('button', { name: '切换并重新加载' }).click()
  await page.getByLabel('消息输入框').waitFor({ state: 'visible', timeout: 15_000 })

  const saved = await page.evaluate(() =>
    JSON.parse(window.localStorage.getItem('colax.hola.runtime.v1') ?? '{}'),
  )
  expect(saved.mode).toBe('local')
  expect(saved.initialized).toBe(true)
})
