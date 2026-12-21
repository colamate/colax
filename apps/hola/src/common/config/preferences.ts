/**
 * @name preferences.ts
 * @description 产品偏好只属于当前浏览器，无需同步到服务端。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { Locale } from '@common/i18n/messages'
import {
  DEFAULT_PERMISSION_PRESET,
  isPermissionPresetId,
  type PermissionPresetId,
} from '@common/config/permissions'

/** 产品偏好只属于当前浏览器，无需同步到服务端。 */
export const PREFERENCES_KEY = 'colax.hola.preferences.v1'
/** 会话列表展示方式（平铺 / 项目聚合）的存储键。 */
export const SESSION_VIEW_KEY = 'colax.hola.session-view.v1'

/** 主题三态：显式明/暗，或跟随操作系统。 */
export type ThemeMode = 'light' | 'dark' | 'system'
/** UI 密度，影响控件高度与留白。 */
export type Density = 'compact' | 'standard' | 'relaxed'
/** 字号档位：只缩放字阶，不改变控件尺寸。 */
export type FontSize = 'small' | 'standard' | 'large'
/** 圆角档位：覆盖圆角令牌阶梯。 */
export type RadiusScale = 'small' | 'standard' | 'large'
/** 会话列表展示方式。 */
export type SessionView = 'flat' | 'project'
/** 工作区会话筛选：全部（含已归档）/ 仅进行中 / 仅已归档。 */
export type SessionArchiveFilter = 'all' | 'active' | 'archived'
/** 工作区归档筛选的存储键。 */
export const SESSION_ARCHIVE_FILTER_KEY = 'colax.hola.session-archive-filter.v1'

/** 对话工作步骤展示档位，对齐 DSH ui-chat 的 transcriptView。 */
export type TranscriptViewMode = 'compact' | 'standard' | 'detailed' | 'verbose'
/** 已完成轮次的过程自动收起时机。 */
export type CollapseTiming = 'completion' | 'next-input'
/** 折叠时保留的助手回复范围。 */
export type FoldedReplies = 'all' | 'final'

/** 浏览器本地保存的外观与会话列表偏好。 */
export interface Preferences {
  themeMode: ThemeMode
  density: Density
  primaryColor: string
  fontSize: FontSize
  radius: RadiusScale
  transcriptMode: TranscriptViewMode
  collapseTiming: CollapseTiming
  foldedReplies: FoldedReplies
  locale: Locale
  /** 新建会话的默认权限预设；已有会话可在输入区单独切换。 */
  defaultPermission: PermissionPresetId
}

/** 首次访问或存储损坏时使用的默认偏好。 */
export const DEFAULT_PREFERENCES: Preferences = {
  themeMode: 'system',
  density: 'standard',
  primaryColor: '#4176e6',
  fontSize: 'standard',
  radius: 'standard',
  transcriptMode: 'standard',
  collapseTiming: 'completion',
  foldedReplies: 'all',
  locale: 'zh',
  defaultPermission: DEFAULT_PERMISSION_PRESET,
}

/**
 * 历史默认强调色：v0.10.0 起对齐 Harness 的 #4176e6。
 * 旧值属于"未自定义"，读取时迁移到新默认，避免老用户停留在旧蓝。
 */
const LEGACY_PRIMARY_COLORS = new Set(['#1677ff'])

const THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'system']
const DENSITIES: readonly Density[] = ['compact', 'standard', 'relaxed']
const FONT_SIZES: readonly FontSize[] = ['small', 'standard', 'large']
const RADIUS_SCALES: readonly RadiusScale[] = ['small', 'standard', 'large']
const TRANSCRIPT_MODES: readonly TranscriptViewMode[] = [
  'compact',
  'standard',
  'detailed',
  'verbose',
]
const COLLAPSE_TIMINGS: readonly CollapseTiming[] = ['completion', 'next-input']
const FOLDED_REPLIES_OPTIONS: readonly FoldedReplies[] = ['all', 'final']

function isTranscriptMode(value: unknown): value is TranscriptViewMode {
  return typeof value === 'string' && TRANSCRIPT_MODES.includes(value as TranscriptViewMode)
}

function isCollapseTiming(value: unknown): value is CollapseTiming {
  return typeof value === 'string' && COLLAPSE_TIMINGS.includes(value as CollapseTiming)
}

function isFoldedReplies(value: unknown): value is FoldedReplies {
  return typeof value === 'string' && FOLDED_REPLIES_OPTIONS.includes(value as FoldedReplies)
}

function isThemeMode(value: unknown): value is ThemeMode {
  return typeof value === 'string' && THEME_MODES.includes(value as ThemeMode)
}

function isDensity(value: unknown): value is Density {
  return typeof value === 'string' && DENSITIES.includes(value as Density)
}

function isFontSize(value: unknown): value is FontSize {
  return typeof value === 'string' && FONT_SIZES.includes(value as FontSize)
}

function isRadiusScale(value: unknown): value is RadiusScale {
  return typeof value === 'string' && RADIUS_SCALES.includes(value as RadiusScale)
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
      // 只接受 6 位十六进制色值；历史默认色迁移到当前默认，避免老用户停留在旧蓝。
      primaryColor:
        typeof parsed.primaryColor === 'string' && /^#[0-9a-f]{6}$/i.test(parsed.primaryColor)
          ? LEGACY_PRIMARY_COLORS.has(parsed.primaryColor.toLowerCase())
            ? DEFAULT_PREFERENCES.primaryColor
            : parsed.primaryColor
          : DEFAULT_PREFERENCES.primaryColor,
      fontSize: isFontSize(parsed.fontSize) ? parsed.fontSize : DEFAULT_PREFERENCES.fontSize,
      radius: isRadiusScale(parsed.radius) ? parsed.radius : DEFAULT_PREFERENCES.radius,
      transcriptMode: isTranscriptMode(parsed.transcriptMode)
        ? parsed.transcriptMode
        : DEFAULT_PREFERENCES.transcriptMode,
      collapseTiming: isCollapseTiming(parsed.collapseTiming)
        ? parsed.collapseTiming
        : DEFAULT_PREFERENCES.collapseTiming,
      foldedReplies: isFoldedReplies(parsed.foldedReplies)
        ? parsed.foldedReplies
        : DEFAULT_PREFERENCES.foldedReplies,
      locale: parsed.locale === 'en' ? 'en' : 'zh',
      defaultPermission: isPermissionPresetId(parsed.defaultPermission)
        ? parsed.defaultPermission
        : DEFAULT_PREFERENCES.defaultPermission,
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

/** 校验归档筛选值；未知值回退为隐藏已归档。 */
export function parseSessionArchiveFilter(raw: string | null | undefined): SessionArchiveFilter {
  return raw === 'all' || raw === 'archived' ? raw : 'active'
}

/** 读取工作区归档筛选；存储不可用时默认隐藏已归档。 */
export function readSessionArchiveFilter(
  storage: Pick<Storage, 'getItem'> | undefined = safeStorage(),
): SessionArchiveFilter {
  try {
    return parseSessionArchiveFilter(storage?.getItem(SESSION_ARCHIVE_FILTER_KEY))
  } catch {
    return 'active'
  }
}

/** 保存工作区归档筛选，失败时仅影响下次打开。 */
export function writeSessionArchiveFilter(
  filter: SessionArchiveFilter,
  storage: Pick<Storage, 'setItem'> | undefined = safeStorage(),
): void {
  try {
    storage?.setItem(SESSION_ARCHIVE_FILTER_KEY, filter)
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

/** 最近打开会话的存储键：登录过期后回到原会话。 */
export const LAST_SESSION_KEY = 'colax.hola.active-session.v1'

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

/**
 * 读取最近打开的会话 id；存储不可用或无记录时返回 null。
 *
 * @param storage 可注入的存储实现，默认使用 `window.localStorage`
 */
export function readLastSessionId(
  storage: Pick<Storage, 'getItem'> | undefined = safeStorage(),
): string | null {
  try {
    return storage?.getItem(LAST_SESSION_KEY) ?? null
  } catch {
    return null
  }
}

/**
 * 记录最近打开的会话；传入 null 表示清除。
 * 存储不可用时不阻断会话切换。
 */
export function rememberSessionId(
  id: string | null,
  storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined = safeStorage(),
): void {
  try {
    if (id === null) storage?.removeItem(LAST_SESSION_KEY)
    else storage?.setItem(LAST_SESSION_KEY, id)
  } catch {
    // 存储不可用时不阻断会话切换。
  }
}
