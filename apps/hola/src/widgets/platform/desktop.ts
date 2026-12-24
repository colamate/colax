/**
 * @name desktop.ts
 * @description Desktop target: the Tauri shell loads the same frontend bundle, and the
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  defaultCloudApiBase,
  defaultLocalApiBase,
  isOnlineEdition,
  readDesktopRuntimeConfig,
} from '@widget/platform/runtime-config'
import type { PlatformAdapter } from '@widget/platform/types'

/**
 * Desktop target: the Tauri shell loads the same frontend bundle and switches
 * between the cloud Server (remote MySQL) and a bundled local Server (SQLite)
 * at runtime. No browser cookie domain is set because the WebView is host-only.
 */
const buildTimeCloudBase = defaultCloudApiBase()

export const desktopPlatform: PlatformAdapter = {
  name: 'desktop',
  deployType: 'desktop',
  get apiBase() {
    const config = readDesktopRuntimeConfig()
    return config.mode === 'local'
      ? config.localApiBase || defaultLocalApiBase()
      : config.cloudApiBase || buildTimeCloudBase
  },
  get cloudApiBase() {
    return readDesktopRuntimeConfig().cloudApiBase || buildTimeCloudBase
  },
  get storageMode() {
    return isOnlineEdition ? 'cloud' : readDesktopRuntimeConfig().mode
  },
  authCookieDomain: () => undefined,
  openUrl: (url) => {
    // The desktop WebView navigates in place; an external-browser handoff would
    // belong to a Tauri shell command, not to shared UI code.
    window.location.assign(url)
  },
}
