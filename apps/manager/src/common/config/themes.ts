/**
 * @name themes.ts
 * @description 主题设置拆成三个正交维度：明暗、字号、布局密度。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { accentTokens } from '@common/config/accent'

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
  // 强调色写入全局令牌，并同步派生柔光底与反白文字，保证按钮与选中态一起变化。
  const accent = accentTokens(settings.primaryColor, isDark(settings.mode))
  root.style.setProperty('--c-accent', accent.accent)
  root.style.setProperty('--c-accent-soft', accent.soft)
  root.style.setProperty('--c-accent-fg', accent.fg)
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
