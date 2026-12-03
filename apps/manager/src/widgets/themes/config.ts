/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { theme, type ThemeConfig } from 'antd'

export type ThemeMode = 'light' | 'dark' | 'system'
export type FontScale = 'small' | 'standard' | 'large'
export type Density = 'compact' | 'standard' | 'relaxed'

/**
 * 主题设置拆成三个正交维度：明暗、字号、布局密度。
 * 任意一项都能单独调整，互不覆盖；主色作为可选强调色单独保存。
 */
export interface ThemeSettings {
  mode: ThemeMode
  fontScale: FontScale
  density: Density
  primaryColor: string
}

const STORAGE_KEY = 'colax.manager.theme.v2'
const LEGACY_STORAGE_KEY = 'colax.manager.theme.v1'

export const DEFAULT_THEME: ThemeSettings = {
  mode: 'light',
  fontScale: 'standard',
  density: 'standard',
  primaryColor: '#0071e3',
}

export const PRESET_COLORS = [
  '#0071e3',
  '#5e5ce6',
  '#30b0c7',
  '#34c759',
  '#ff9f0a',
  '#ff375f',
  '#8e8e93',
]

export const FONT_SIZE_LABELS: Record<FontScale, string> = {
  small: '小',
  standard: '标准',
  large: '大',
}

export const DENSITY_LABELS: Record<Density, string> = {
  compact: '紧凑',
  standard: '标准',
  relaxed: '宽松',
}

export const MODE_LABELS: Record<ThemeMode, string> = {
  light: '浅色',
  dark: '深色',
  system: '跟随系统',
}

/** 字号只影响文字与行高，不改变内边距和控件高度（与布局密度正交）。 */
interface TypeScale {
  base: number
  sm: number
  lg: number
  heading5: number
  heading4: number
  lineHeight: number
}

const TYPE_SCALE: Record<FontScale, TypeScale> = {
  small: { base: 13, sm: 12, lg: 15, heading5: 14, heading4: 16, lineHeight: 20 },
  standard: { base: 14, sm: 12, lg: 15, heading5: 15, heading4: 17, lineHeight: 22 },
  large: { base: 16, sm: 13, lg: 19, heading5: 17, heading4: 19, lineHeight: 24 },
}

/** 布局密度只影响纵向节奏与留白，不改变字号。 */
interface DensityTokens {
  controlHeight: number
  menuItemHeight: number
  menuItemMargin: number
  headerHeight: number
  pagePadding: number
  cardPadding: number
  tableCellBlock: number
  tableCellInline: number
}

export const DENSITY_TOKENS: Record<Density, DensityTokens> = {
  compact: {
    controlHeight: 28,
    menuItemHeight: 36,
    menuItemMargin: 2,
    headerHeight: 52,
    pagePadding: 16,
    cardPadding: 14,
    tableCellBlock: 8,
    tableCellInline: 12,
  },
  standard: {
    controlHeight: 32,
    menuItemHeight: 40,
    menuItemMargin: 3,
    headerHeight: 56,
    pagePadding: 24,
    cardPadding: 20,
    tableCellBlock: 12,
    tableCellInline: 16,
  },
  relaxed: {
    controlHeight: 40,
    menuItemHeight: 46,
    menuItemMargin: 4,
    headerHeight: 64,
    pagePadding: 32,
    cardPadding: 28,
    tableCellBlock: 16,
    tableCellInline: 20,
  },
}

export const FONT_FAMILY = [
  '-apple-system',
  'BlinkMacSystemFont',
  '"SF Pro Text"',
  '"SF Pro Display"',
  '"PingFang SC"',
  '"Helvetica Neue"',
  '"Microsoft YaHei"',
  'sans-serif',
].join(', ')

function prefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
}

/** 把 light/dark/system 解析成当前实际生效的明暗。 */
export function isDark(mode: ThemeMode): boolean {
  return mode === 'dark' || (mode === 'system' && prefersDark())
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    // 隐私模式 / 存储被禁用时退回内存默认值，不阻塞渲染。
    return null
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // 忽略写入失败，界面本次仍可切换。
  }
}

export function loadTheme(): ThemeSettings {
  const raw = readStorage(STORAGE_KEY)
  if (raw !== null) {
    try {
      return normalize(JSON.parse(raw) as Partial<ThemeSettings>)
    } catch {
      return DEFAULT_THEME
    }
  }

  const legacy = readStorage(LEGACY_STORAGE_KEY)
  if (legacy !== null) {
    try {
      const parsed = JSON.parse(legacy) as { preset?: string; primaryColor?: string }
      const preset = parsed.preset ?? 'light'
      return normalize({
        mode: preset.startsWith('dark') ? 'dark' : 'light',
        density: preset.endsWith('compact') ? 'compact' : 'standard',
        primaryColor: parsed.primaryColor,
      })
    } catch {
      return DEFAULT_THEME
    }
  }

  return DEFAULT_THEME
}

function normalize(parsed: Partial<ThemeSettings>): ThemeSettings {
  return {
    mode: parsed.mode === 'dark' || parsed.mode === 'system' ? parsed.mode : 'light',
    fontScale:
      parsed.fontScale === 'small' || parsed.fontScale === 'large' ? parsed.fontScale : 'standard',
    density:
      parsed.density === 'compact' || parsed.density === 'relaxed' ? parsed.density : 'standard',
    primaryColor: validColor(parsed.primaryColor)
      ? parsed.primaryColor!
      : DEFAULT_THEME.primaryColor,
  }
}

export function saveTheme(settings: ThemeSettings): void {
  writeStorage(STORAGE_KEY, JSON.stringify(settings))
}

/** 把三个维度写到 <html> 上，CSS 变量据此切换；首帧由 index.html 的内联脚本完成。 */
export function applyDocumentTheme(settings: ThemeSettings): void {
  const root = document.documentElement
  root.dataset.managerTheme = isDark(settings.mode) ? 'dark' : 'light'
  root.dataset.managerFont = settings.fontScale
  root.dataset.managerDensity = settings.density
  root.style.colorScheme = isDark(settings.mode) ? 'dark' : 'light'
}

/** 跟随系统时监听系统明暗变化，实时同步，无需刷新。 */
export function watchSystemTheme(onChange: () => void): () => void {
  const query = window.matchMedia('(prefers-color-scheme: dark)')
  const listener = (): void => onChange()
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}

function validColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
}

export function themeConfigOf(settings: ThemeSettings): ThemeConfig {
  const dark = isDark(settings.mode)
  const density = DENSITY_TOKENS[settings.density]
  const type = TYPE_SCALE[settings.fontScale]

  return {
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: settings.primaryColor,
      colorInfo: settings.primaryColor,
      fontFamily: FONT_FAMILY,
      fontSize: type.base,
      fontSizeSM: type.sm,
      fontSizeLG: type.lg,
      fontSizeHeading4: type.heading4,
      fontSizeHeading5: type.heading5,
      // antd 的 lineHeight 是 CSS 无单位行高，必须传倍数；传 22 会被当成 22 倍字号。
      lineHeight: type.lineHeight / type.base,
      controlHeight: density.controlHeight,
      borderRadius: 10,
      borderRadiusLG: 14,
      wireframe: false,
      colorBgLayout: dark ? '#000000' : '#f5f5f7',
      colorBgContainer: dark ? '#1c1c1e' : '#ffffff',
      colorBgElevated: dark ? '#2c2c2e' : '#ffffff',
      colorText: dark ? '#f5f5f7' : '#1d1d1f',
      colorTextSecondary: dark ? '#a1a1a6' : '#6e6e73',
      colorBorderSecondary: dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
    },
    components: {
      Layout: {
        headerBg: 'transparent',
        bodyBg: 'transparent',
        siderBg: 'transparent',
        headerHeight: density.headerHeight,
        headerPadding: `0 ${density.pagePadding}px`,
      },
      Menu: {
        itemHeight: density.menuItemHeight,
        itemBorderRadius: 8,
        itemMarginInline: 8,
        itemMarginBlock: density.menuItemMargin,
        itemSelectedBg: dark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.06)',
        itemSelectedColor: dark ? '#f5f5f7' : '#1d1d1f',
        itemColor: dark ? 'rgba(235, 235, 245, 0.72)' : 'rgba(29, 29, 31, 0.72)',
        itemHoverBg: dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
        // theme="dark" 的 Menu 走的是 darkItem* 这一组 token，不设会退回 antd 默认的亮蓝。
        darkItemBg: 'transparent',
        darkItemColor: 'rgba(235, 235, 245, 0.72)',
        darkItemHoverBg: 'rgba(255, 255, 255, 0.06)',
        darkItemSelectedBg: 'rgba(255, 255, 255, 0.1)',
        darkItemSelectedColor: '#f5f5f7',
      },
      Table: {
        headerBg: 'transparent',
        headerSplitColor: 'transparent',
        cellPaddingBlock: density.tableCellBlock,
        cellPaddingInline: density.tableCellInline,
        borderColor: dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
      },
      Button: {
        primaryShadow: 'none',
        defaultShadow: 'none',
        fontWeight: 500,
      },
      Segmented: {
        trackBg: dark ? 'rgba(120, 120, 128, 0.24)' : 'rgba(120, 120, 128, 0.12)',
        itemSelectedBg: dark ? '#48484a' : '#ffffff',
      },
      Card: {
        paddingLG: density.cardPadding,
      },
      Drawer: {
        colorBgElevated: dark ? '#1c1c1e' : '#f5f5f7',
      },
    },
  }
}
