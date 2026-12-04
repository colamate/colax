/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

/** 产品偏好只属于当前浏览器，无需同步到服务端。 */
export const PREFERENCES_KEY = 'colax.hola.preferences.v1'
/** 会话列表展示方式（平铺 / 项目聚合）的存储键。 */
export const SESSION_VIEW_KEY = 'colax.hola.session-view.v1'

/** 主题三态：显式明/暗，或跟随操作系统。 */
export type ThemeMode = 'light' | 'dark' | 'system'
/** UI 密度，影响控件高度与留白。 */
export type Density = 'compact' | 'standard' | 'relaxed'
/** 会话列表展示方式。 */
export type SessionView = 'flat' | 'project'

/** 浏览器本地保存的外观与会话列表偏好。 */
export interface Preferences {
  themeMode: ThemeMode
  density: Density
  primaryColor: string
}

/** 首次访问或存储损坏时使用的默认偏好。 */
export const DEFAULT_PREFERENCES: Preferences = {
  themeMode: 'system',
  density: 'standard',
  primaryColor: '#1677ff',
}

const THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'system']
const DENSITIES: readonly Density[] = ['compact', 'standard', 'relaxed']

function isThemeMode(value: unknown): value is ThemeMode {
  return typeof value === 'string' && THEME_MODES.includes(value as ThemeMode)
}

function isDensity(value: unknown): value is Density {
  return typeof value === 'string' && DENSITIES.includes(value as Density)
}

/** 逐字段解析存储值，旧版本只缺某个字段时仍保留其余偏好。 */
export function parsePreferences(raw: string | null | undefined): Preferences {
  if (raw === null || raw === undefined || raw === '') {
    return DEFAULT_PREFERENCES
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    return {
      themeMode: isThemeMode(parsed.themeMode) ? parsed.themeMode : DEFAULT_PREFERENCES.themeMode,
      density: isDensity(parsed.density) ? parsed.density : DEFAULT_PREFERENCES.density,
      // 只接受 6 位十六进制色值，防止任意字符串进入 Ant Design token。
      primaryColor:
        typeof parsed.primaryColor === 'string' && /^#[0-9a-f]{6}$/i.test(parsed.primaryColor)
          ? parsed.primaryColor
          : DEFAULT_PREFERENCES.primaryColor,
    }
  } catch {
    return DEFAULT_PREFERENCES
  }
}

/**
 * 读取本地偏好；存储不可用或内容损坏时返回默认值。
 *
 * @param storage 可注入的存储实现，默认使用 `window.localStorage`
 */
export function readPreferences(
  storage: Pick<Storage, 'getItem'> | undefined = safeStorage(),
): Preferences {
  if (storage === undefined) {
    return DEFAULT_PREFERENCES
  }
  try {
    return parsePreferences(storage.getItem(PREFERENCES_KEY))
  } catch {
    return DEFAULT_PREFERENCES
  }
}

/**
 * 写入本地偏好；受隐私模式限制时静默失败，不影响当前页面。
 *
 * @param preferences 完整偏好对象
 */
export function writePreferences(
  preferences: Preferences,
  storage: Pick<Storage, 'setItem'> | undefined = safeStorage(),
): void {
  try {
    storage?.setItem(PREFERENCES_KEY, JSON.stringify(preferences))
  } catch {
    // 加固浏览器可能禁用存储；失败时偏好只保留在当前会话内。
  }
}

/**
 * 把三态主题模式与系统偏好合成为最终明暗状态。
 *
 * @param mode 用户选择的主题模式
 * @param systemDark 操作系统当前是否为暗色
 */
export function resolveDark(mode: ThemeMode, systemDark: boolean): boolean {
  if (mode === 'system') {
    return systemDark
  }
  return mode === 'dark'
}

/** 校验存储的展示方式；未知值回退为项目聚合。 */
export function parseSessionView(raw: string | null | undefined): SessionView {
  return raw === 'flat' || raw === 'project' ? raw : 'project'
}

/** 读取会话列表展示方式；存储不可用时返回项目聚合。 */
export function readSessionView(
  storage: Pick<Storage, 'getItem'> | undefined = safeStorage(),
): SessionView {
  try {
    return parseSessionView(storage?.getItem(SESSION_VIEW_KEY))
  } catch {
    return 'project'
  }
}

/** 保存会话列表展示方式，失败时仅影响下次打开。 */
export function writeSessionView(
  view: SessionView,
  storage: Pick<Storage, 'setItem'> | undefined = safeStorage(),
): void {
  try {
    storage?.setItem(SESSION_VIEW_KEY, view)
  } catch {
    // 存储失败不影响当前标签页，选择仍保留在内存状态中。
  }
}

function safeStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage
  } catch {
    return undefined
  }
}

/** 左侧栏收起状态的存储键。 */
export const SIDEBAR_COLLAPSED_KEY = 'colax.hola.sidebar-collapsed.v1'

/** 读取左侧栏是否收起；存储不可用时默认展开。 */
export function readSidebarCollapsed(
  storage: Pick<Storage, 'getItem'> | undefined = safeStorage(),
): boolean {
  try {
    return storage?.getItem(SIDEBAR_COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

/** 保存左侧栏收起状态。 */
export function writeSidebarCollapsed(
  collapsed: boolean,
  storage: Pick<Storage, 'setItem'> | undefined = safeStorage(),
): void {
  try {
    storage?.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0')
  } catch {
    // 存储失败只影响下次打开。
  }
}
