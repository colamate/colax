/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import type { PlatformAdapter } from './types'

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
  apiBase,
  authCookieDomain: () => (isLoopback(hostname) ? undefined : hostname),
  openUrl: (url) => {
    window.location.assign(url)
  },
}
