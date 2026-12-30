/**
 * @name vitest.config.ts
 * @description Server vitest.config.ts 的代码实现
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@biz': fileURLToPath(new URL('./src/servers/biz', import.meta.url)),
      '@common': fileURLToPath(new URL('./src/servers/common', import.meta.url)),
      '@widget': fileURLToPath(new URL('./src/servers/widgets', import.meta.url)),
      '@worker': fileURLToPath(new URL('./worker', import.meta.url)),
      '@support': fileURLToPath(new URL('./tests/support', import.meta.url)),
    },
  },
  test: {
    globalSetup: ['./tests/support/global-setup.ts'],
    setupFiles: ['./tests/support/mail-capture.ts'],
  },
})
