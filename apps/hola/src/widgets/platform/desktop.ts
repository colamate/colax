/**
 * @name desktop.ts
 * @description Desktop target: the Tauri shell loads the same frontend bundle, and the
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { PlatformAdapter } from '@widget/platform/types'

/**
 * Desktop target: the Tauri shell loads the same frontend bundle, and the
 * Server is reached over loopback (or an explicitly configured sidecar port).
 * No browser cookie domain is set because the WebView is host-only.
 */
const apiBase = (
  import.meta.env.VITE_DESKTOP_API_BASE ??
  import.meta.env.VITE_API_BASE ??
  'http://127.0.0.1:3000'
).replace(/\/$/, '')

export const desktopPlatform: PlatformAdapter = {
  name: 'desktop',
  deployType: 'desktop',
  apiBase,
  authCookieDomain: () => undefined,
  openUrl: (url) => {
    // The desktop WebView navigates in place; an external-browser handoff would
    // belong to a Tauri shell command, not to shared UI code.
    window.location.assign(url)
  },
}
