/**
 * @name local-runtime.ts
 * @description 桌面本地运行时生命周期：调用 Tauri 命令启动/停止本地 SQLite Server sidecar。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import {
  normalizeBaseUrl,
  readDesktopRuntimeConfig,
  writeDesktopRuntimeConfig,
} from '@widget/platform/runtime-config'

interface TauriInternals {
  invoke?: <T>(command: string, args?: Record<string, unknown>) => Promise<T>
}

interface LocalRuntimeInfo {
  apiBase: string
  dataPath?: string
}

/**
 * 调用 Tauri 命令；非桌面外壳返回 undefined。
 *
 * @param command Rust 命令名
 * @param args 命令参数
 * @returns 命令 Promise；无 Tauri 桥时返回 undefined
 */
export function tauriInvoke<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> | undefined {
  if (typeof window === 'undefined') return undefined
  const internals = (window as unknown as { __TAURI_INTERNALS__?: TauriInternals })
    .__TAURI_INTERNALS__
  if (typeof internals?.invoke !== 'function') return undefined
  return internals.invoke<T>(command, args)
}

/** 当前是否运行在支持本地运行时的 Tauri 桌面外壳中。 */
export function hasLocalRuntimeBridge(): boolean {
  if (typeof window === 'undefined') return false
  const internals = (window as unknown as { __TAURI_INTERNALS__?: TauriInternals })
    .__TAURI_INTERNALS__
  return typeof internals?.invoke === 'function'
}

/**
 * 启动本地 SQLite 运行时并把实际监听地址写回运行时配置。
 * 浏览器开发态没有 Tauri 桥时直接返回当前本地地址（由开发者手动启动 Server）。
 *
 * @returns 本地 Server API 基地址
 * @throws 桌面端 sidecar 启动失败时抛出中文错误
 */
export async function startLocalRuntime(): Promise<string> {
  const invoke = tauriInvoke<LocalRuntimeInfo>('start_local_runtime', {
    cloudApiBase: readDesktopRuntimeConfig().cloudApiBase,
  })
  if (invoke === undefined) {
    return writeDesktopRuntimeConfig({}).localApiBase
  }
  let info: LocalRuntimeInfo
  try {
    info = await invoke
  } catch (error) {
    throw new Error(`本地运行时启动失败：${error instanceof Error ? error.message : String(error)}`)
  }
  const base = normalizeBaseUrl(info.apiBase)
  if (base === undefined) {
    throw new Error('本地运行时返回了无效的服务地址')
  }
  writeDesktopRuntimeConfig({ localApiBase: base })
  return base
}

/** 请求桌面外壳停止本地运行时；浏览器态无操作。 */
export async function stopLocalRuntime(): Promise<void> {
  const invoke = tauriInvoke<void>('stop_local_runtime')
  if (invoke !== undefined) {
    await invoke.catch(() => undefined)
  }
}
