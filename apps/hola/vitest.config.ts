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
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
  },
})
