/**
 * @name playwright.config.ts
 * @description Hola UI 冒烟（Playwright）。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { defineConfig, devices } from '@playwright/test'

/**
 * Hola UI 冒烟（Playwright）。
 *
 * 前置条件（不自动拉起 dev server，避免和开发中的进程抢端口）：
 *   pnpm dev                                # Server 3000
 *   pnpm --filter @colax/hola dev           # Hola 5175
 *
 * 运行：
 *   pnpm --filter @colax/hola test:ui
 *   HOLA_URL=http://127.0.0.1:5175 HOLA_API_URL=http://127.0.0.1:3000 pnpm --filter @colax/hola test:ui
 *
 * 用例通过 API 注册唯一账号，再用真实登录表单进入；会话在结束时通过 API 删除。
 */
const baseURL = process.env.HOLA_URL ?? 'http://127.0.0.1:5175'

export default defineConfig({
  testDir: './test/ui',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL,
    locale: 'zh-CN',
    viewport: { width: 1440, height: 900 },
    // 用完整 Chromium 的新无头模式，避免额外下载 headless shell。
    channel: 'chromium',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
