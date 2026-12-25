/**
 * @name webcli.ts
 * @description 桌面端 WebCli_PRO 扩展安装桥：调用 Tauri 命令复制扩展、打开 Chrome 扩展页与定位目录。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { hasLocalRuntimeBridge, tauriInvoke } from '@widget/platform/local-runtime'

/** 桌面端返回的扩展安装信息。 */
export interface DesktopWebcliInstallInfo {
  readonly extensionDir: string
  readonly sourceDir: string
  readonly installed: boolean
  readonly openedChrome: boolean
  readonly revealed: boolean
}

/** 当前是否运行在可调用 WebCLI 安装命令的 Tauri 桌面外壳中。 */
export function hasDesktopWebcliBridge(): boolean {
  return hasLocalRuntimeBridge()
}

/** 读取桌面端本地扩展安装信息；非桌面端返回 undefined。 */
export async function desktopWebcliInstallInfo(): Promise<DesktopWebcliInstallInfo | undefined> {
  const invoke = tauriInvoke<DesktopWebcliInstallInfo>('webcli_install_info')
  if (invoke === undefined) return undefined
  return invoke
}

/** 桌面端复制扩展并打开 Chrome 扩展页；非桌面端返回 undefined。 */
export async function desktopInstallWebcliExtension(): Promise<
  DesktopWebcliInstallInfo | undefined
> {
  const invoke = tauriInvoke<DesktopWebcliInstallInfo>('install_webcli_extension')
  if (invoke === undefined) return undefined
  return invoke
}

/** 桌面端打开 Chrome 扩展管理页；非桌面端返回 undefined。 */
export async function desktopOpenChromeExtensions(): Promise<boolean | undefined> {
  const invoke = tauriInvoke<boolean>('open_chrome_extensions')
  if (invoke === undefined) return undefined
  return invoke
}

/** 桌面端在文件管理器中定位扩展目录；非桌面端返回 undefined。 */
export async function desktopRevealWebcliExtension(): Promise<string | undefined> {
  const invoke = tauriInvoke<string>('reveal_webcli_extension_dir')
  if (invoke === undefined) return undefined
  return invoke
}
