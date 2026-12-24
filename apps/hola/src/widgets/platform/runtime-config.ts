/**
 * @name runtime-config.ts
 * @description 桌面端运行时配置：云版本/本地版本模式、云端地址与本地运行时端口持久化。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/** 桌面端存储模式：云端 MySQL 或本地 SQLite。 */
export type DesktopStorageMode = 'cloud' | 'local'

/** 桌面端运行时配置，存储在 WebView localStorage 中。 */
export interface DesktopRuntimeConfig {
  /** 用户是否已完成首次模式选择。 */
  initialized: boolean
  mode: DesktopStorageMode
  /** 云端 Server 基地址；云模式会话与所有模式的注册/登录均使用该地址。 */
  cloudApiBase: string
  /** 本地 sidecar Server 基地址；仅本地模式使用。 */
  localApiBase: string
}

/** 在线版桌面端构建标记：只提供云端模式，不打包本地 SQLite 运行时。 */
export const isOnlineEdition = import.meta.env.VITE_HOLA_EDITION === 'online'

export const RUNTIME_CONFIG_KEY = 'colax.hola.runtime.v1'
export const RUNTIME_CONFIG_EVENT = 'colax:runtime-config-changed'

/**
 * 当前桌面构建可选择的存储模式；在线版桌面端只提供云端模式。
 *
 * @param online 是否为在线版桌面端构建，默认取构建标记
 * @returns 可用模式列表
 */
export function availableDesktopModes(
  online: boolean = isOnlineEdition,
): readonly DesktopStorageMode[] {
  return online ? ['cloud'] : ['cloud', 'local']
}

const DEFAULT_LOCAL_API_BASE = 'http://127.0.0.1:3000'

function buildTimeCloudBase(): string {
  return (
    import.meta.env.VITE_DESKTOP_API_BASE ??
    import.meta.env.VITE_API_BASE ??
    'http://127.0.0.1:3000'
  )
}

/**
 * 规范化并校验服务器基地址。
 *
 * @param value 用户输入或持久化的 URL 字符串
 * @returns 合法时返回去掉结尾斜杠的基地址，否则返回 undefined
 */
export function normalizeBaseUrl(value: string): string | undefined {
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return undefined
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
  if (url.username !== '' || url.password !== '') return undefined
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '')
}

/** 构建期注入的默认云端地址。 */
export function defaultCloudApiBase(): string {
  return buildTimeCloudBase().replace(/\/+$/, '')
}

/** 默认本地 Server 地址（开发态 3000，桌面运行时启动后更新为随机端口）。 */
export function defaultLocalApiBase(): string {
  return DEFAULT_LOCAL_API_BASE
}

function createDefaultConfig(): DesktopRuntimeConfig {
  return {
    initialized: false,
    mode: 'cloud',
    cloudApiBase: defaultCloudApiBase(),
    localApiBase: DEFAULT_LOCAL_API_BASE,
  }
}

function parseConfig(raw: string | null): DesktopRuntimeConfig {
  if (raw === null || raw === '') return createDefaultConfig()
  try {
    const parsed = JSON.parse(raw) as Partial<DesktopRuntimeConfig>
    const cloud =
      typeof parsed.cloudApiBase === 'string' ? normalizeBaseUrl(parsed.cloudApiBase) : undefined
    const local =
      typeof parsed.localApiBase === 'string' ? normalizeBaseUrl(parsed.localApiBase) : undefined
    return {
      initialized: parsed.initialized === true,
      mode: isOnlineEdition ? 'cloud' : parsed.mode === 'local' ? 'local' : 'cloud',
      cloudApiBase: cloud ?? defaultCloudApiBase(),
      localApiBase: local ?? DEFAULT_LOCAL_API_BASE,
    }
  } catch {
    return createDefaultConfig()
  }
}

/**
 * 读取当前桌面端运行时配置；浏览器禁用 localStorage 时返回默认配置。
 *
 * @returns 完整且经过校验的运行时配置
 */
export function readDesktopRuntimeConfig(): DesktopRuntimeConfig {
  try {
    return parseConfig(
      typeof window === 'undefined' ? null : window.localStorage.getItem(RUNTIME_CONFIG_KEY),
    )
  } catch {
    return createDefaultConfig()
  }
}

/**
 * 合并更新运行时配置并广播变更事件。
 *
 * @param patch 需要覆盖的配置字段
 * @returns 写入后的完整配置
 */
export function writeDesktopRuntimeConfig(
  patch: Partial<DesktopRuntimeConfig>,
): DesktopRuntimeConfig {
  const current = readDesktopRuntimeConfig()
  const cloudApiBase =
    typeof patch.cloudApiBase === 'string'
      ? (normalizeBaseUrl(patch.cloudApiBase) ?? current.cloudApiBase)
      : current.cloudApiBase
  const localApiBase =
    typeof patch.localApiBase === 'string'
      ? (normalizeBaseUrl(patch.localApiBase) ?? current.localApiBase)
      : current.localApiBase
  const next: DesktopRuntimeConfig = {
    initialized: patch.initialized ?? current.initialized,
    mode: isOnlineEdition
      ? 'cloud'
      : patch.mode === 'local'
        ? 'local'
        : patch.mode === 'cloud'
          ? 'cloud'
          : current.mode,
    cloudApiBase,
    localApiBase,
  }
  try {
    window.localStorage.setItem(RUNTIME_CONFIG_KEY, JSON.stringify(next))
  } catch {
    // 存储不可用时仍更新内存事件，至少当前页面可以继续。
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(RUNTIME_CONFIG_EVENT, { detail: next }))
  }
  return next
}

/**
 * 订阅运行时配置变化。
 *
 * @param listener 配置变更回调
 * @returns 取消订阅函数
 */
export function subscribeRuntimeConfig(
  listener: (config: DesktopRuntimeConfig) => void,
): () => void {
  if (typeof window === 'undefined') return () => undefined
  const handler = (event: Event): void => {
    listener((event as CustomEvent<DesktopRuntimeConfig>).detail ?? readDesktopRuntimeConfig())
  }
  window.addEventListener(RUNTIME_CONFIG_EVENT, handler)
  return () => window.removeEventListener(RUNTIME_CONFIG_EVENT, handler)
}
