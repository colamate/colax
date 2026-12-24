/**
 * @name web.ts
 * @description Loopback development talks to the Server directly; deployed domains use the
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { PlatformAdapter } from '@widget/platform/types'

function isLoopback(hostname: string): boolean {
  return hostname === '127.0.0.1' || hostname === 'localhost'
}

const hostname = typeof location === 'undefined' ? '127.0.0.1' : location.hostname

/**
 * Loopback development talks to the Server directly; deployed domains use the
 * same-origin `/colax-api` proxy from `infra/nginx`.
 */
const apiBase = (
  import.meta.env.VITE_API_BASE ?? (isLoopback(hostname) ? 'http://127.0.0.1:3000' : '/colax-api')
).replace(/\/$/, '')

export const webPlatform: PlatformAdapter = {
  name: 'web',
  // 容器化部署由构建期 VITE_DEPLOY_TYPE=docker 标识，普通 Web 产物保持默认。
  deployType: import.meta.env.VITE_DEPLOY_TYPE === 'docker' ? 'docker' : 'web',
  apiBase,
  cloudApiBase: apiBase,
  storageMode: 'cloud',
  authCookieDomain: () => (isLoopback(hostname) ? undefined : hostname),
  openUrl: (url) => {
    window.location.assign(url)
  },
}
