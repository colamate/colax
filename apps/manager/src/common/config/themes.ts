/**
 * @name themes.ts
 * @description Antd 主题令牌配置：加载、校验、持久化与强调色 CSS 令牌同步。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { accentTokens } from '@common/config/accent'

/** 与 Ant Design 主题编辑器一致的全局 seed token 子集。 */
export interface ThemeTokens {
  colorPrimary: string
  colorInfo: string
  fontSize: number
  sizeStep: number
  sizeUnit: number
  borderRadius: number
  wireframe: boolean
}

export interface ThemeSettings {
  token: ThemeTokens
}

export const THEME_STORAGE_KEY = 'colax.manager.theme.v3'

export const DEFAULT_THEME: ThemeSettings = {
  token: {
    colorPrimary: '#0c45ff',
    colorInfo: '#0c45ff',
    fontSize: 13,
    sizeStep: 4,
    sizeUnit: 2,
    borderRadius: 4,
    wireframe: false,
  },
}

function readStorage(): string | null {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY)
  } catch {
    // 隐私模式 / 存储被禁用时退回内存默认值，不阻塞渲染。
    return null
  }
}

function writeStorage(value: string): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, value)
  } catch {
    // 忽略写入失败，界面本次仍可调整。
  }
}

function validColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
}

function validNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

/**
 * 按默认令牌逐项校验持久化配置，非法值回退默认值。
 *
 * @param parsed 反序列化后的配置对象
 * @returns 合法主题配置
 */
export function normalizeTheme(parsed: unknown): ThemeSettings {
  const raw =
    typeof parsed === 'object' && parsed !== null && 'token' in parsed
      ? (parsed as { token?: unknown }).token
      : undefined
  const token = typeof raw === 'object' && raw !== null ? (raw as Partial<ThemeTokens>) : {}
  const fallback = DEFAULT_THEME.token
  return {
    token: {
      colorPrimary: validColor(token.colorPrimary) ? token.colorPrimary : fallback.colorPrimary,
      colorInfo: validColor(token.colorInfo) ? token.colorInfo : fallback.colorInfo,
      fontSize: validNumber(token.fontSize, 10, 24) ? token.fontSize : fallback.fontSize,
      sizeStep: validNumber(token.sizeStep, 0, 8) ? token.sizeStep : fallback.sizeStep,
      sizeUnit: validNumber(token.sizeUnit, 1, 6) ? token.sizeUnit : fallback.sizeUnit,
      borderRadius: validNumber(token.borderRadius, 0, 24)
        ? token.borderRadius
        : fallback.borderRadius,
      wireframe: typeof token.wireframe === 'boolean' ? token.wireframe : fallback.wireframe,
    },
  }
}

/** 读取持久化主题配置；无配置或数据损坏时返回默认主题。 */
export function loadTheme(): ThemeSettings {
  const raw = readStorage()
  if (raw === null) return DEFAULT_THEME
  try {
    return normalizeTheme(JSON.parse(raw) as unknown)
  } catch {
    return DEFAULT_THEME
  }
}

/** 持久化主题配置。 */
export function saveTheme(settings: ThemeSettings): void {
  writeStorage(JSON.stringify(settings))
}

/** 将主题 fontSize 派生为自定义界面的字号令牌，避免自定义 CSS 与 Antd 缩放脱节。 */
export function fontScaleTokens(fontSize: number): Record<string, string> {
  const base = Math.max(10, Math.min(24, Math.round(fontSize)))
  return {
    '--fs-xs': `${Math.max(10, base - 2)}px`,
    '--fs-sm': `${Math.max(10, base - 1)}px`,
    '--fs-base': `${base}px`,
    '--fs-title': `${Math.max(12, base + 3)}px`,
    '--fs-lg': `${Math.max(12, base + 3)}px`,
    '--fs-xl': `${Math.max(14, base + 7)}px`,
    '--fs-2xl': `${Math.max(16, base + 11)}px`,
  }
}

/** 将品牌色与字号派生为 CSS 令牌，保证自定义 CSS 与 Ant Design 主题一致。 */
export function applyDocumentTheme(settings: ThemeSettings): void {
  const accent = accentTokens(settings.token.colorPrimary, false)
  const root = document.documentElement
  root.style.setProperty('--c-accent', accent.accent)
  root.style.setProperty('--c-accent-soft', accent.soft)
  root.style.setProperty('--c-accent-fg', accent.fg)
  for (const [name, value] of Object.entries(fontScaleTokens(settings.token.fontSize))) {
    root.style.setProperty(name, value)
  }
}
