/**
 * @name vitest.config.ts
 * @description 独立于 `vite.config.ts` 的测试配置：Vite 的 root 是 `src/`，但规范要求
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vitest/config'

/**
 * 独立于 `vite.config.ts` 的测试配置：Vite 的 root 是 `src/`，但规范要求
 * hola 的单元/API 用例放 `test/unit`、`test/api`，所以测试根目录回到包根。
 */
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@common': fileURLToPath(new URL('./src/common', import.meta.url)),
      '@pages': fileURLToPath(new URL('./src/pages', import.meta.url)),
      '@widget': fileURLToPath(new URL('./src/widgets', import.meta.url)),
      '@test': fileURLToPath(new URL('./test', import.meta.url)),
      '@root': fileURLToPath(new URL('.', import.meta.url)),
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
  },
})
