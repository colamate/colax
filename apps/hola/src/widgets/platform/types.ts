/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/**
 * Platform adapter shared by the Web and desktop targets.
 *
 * Page and widget code only imports from `platform/index.ts`; no `isTauri`
 * checks may leak into the UI. Desktop-specific runtime lives behind this
 * interface and in `src-tauri/`.
 */
export interface PlatformAdapter {
  /** Build-time target name, used for diagnostics only. */
  readonly name: 'web' | 'desktop'
  /** 部署形态：Web、Docker 容器或桌面外壳。 */
  readonly deployType: 'web' | 'docker' | 'desktop'
  /** Base URL of the Hola Server API. */
  readonly apiBase: string
  /** Domain attribute for the shared `colax.auth.v1` cookie, if any. */
  authCookieDomain(): string | undefined
  /** Destination of a Harness Host URL returned by `/hosts/ensure`. */
  openUrl(url: string): void
}
