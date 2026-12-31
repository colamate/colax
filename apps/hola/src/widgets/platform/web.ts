/**
 * @name web.ts
 * @description Web 平台适配：API 基地址、父域共享 Cookie 与外链跳转。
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
 * 计算 `colax.auth.v1` 的 Domain 属性。
 *
 * 部署在 `colamuse.com` 子域时升到父域，让 Hola、ucenter 与 API 共享登录态；
 * 本地回环与其它域名保持 host-only，避免把测试 Cookie 发往意外主机。
 *
 * @param host 当前页面的 hostname
 * @returns Cookie Domain；host-only 时返回 undefined
 */
export function authCookieDomainForHostname(host: string): string | undefined {
  if (isLoopback(host)) return undefined
  return host.endsWith('.colamuse.com') ? 'colamuse.com' : host
}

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
  authCookieDomain: () => authCookieDomainForHostname(hostname),
  openUrl: (url) => {
    window.location.assign(url)
  },
}
