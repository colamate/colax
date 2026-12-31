/**
 * @name vite.config.ts
 * @description 用户中心 Vite 配置：React 19、CSS Modules、同源 API 代理与端口 5177。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { fileURLToPath, URL } from 'node:url'

import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  root: 'src',
  publicDir: '../public',
  plugins: [react()],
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
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
  server: {
    host: '127.0.0.1',
    port: 5177,
    strictPort: true,
    proxy: {
      '/colax-api': {
        target: process.env.UCENTER_API_ORIGIN ?? 'http://127.0.0.1:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/colax-api/, ''),
      },
    },
  },
})
