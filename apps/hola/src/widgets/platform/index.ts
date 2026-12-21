/**
 * @name index.ts
 * @description 判断当前是否运行在 Tauri 桌面外壳中。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { desktopPlatform } from '@widget/platform/desktop'
import type { PlatformAdapter } from '@widget/platform/types'
import { webPlatform } from '@widget/platform/web'

/**
 * 判断当前是否运行在 Tauri 桌面外壳中。
 *
 * 构建期 `VITE_PLATFORM=desktop` 优先；未显式指定时以 Tauri 2 注入的
 * `__TAURI_INTERNALS__` 兜底。Web 产物在普通浏览器中两者都不成立，
 * 仍走同源 `/colax-api` 代理。
 *
 * @param platformFlag 构建期注入的 `VITE_PLATFORM` 值
 * @param hasTauriBridge 当前 window 是否挂载了 Tauri 运行时桥
 * @returns 桌面目标返回 `true`，Web 目标返回 `false`
 */
export function isDesktopTarget(
  platformFlag: string | undefined,
  hasTauriBridge: boolean,
): boolean {
  return platformFlag === 'desktop' || hasTauriBridge
}

/** Single selection point for the build target (§3.4 of the standard). */
export const platform: PlatformAdapter = isDesktopTarget(
  import.meta.env.VITE_PLATFORM,
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window,
)
  ? desktopPlatform
  : webPlatform

export type { PlatformAdapter } from '@widget/platform/types'
