/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { theme, type ThemeConfig } from 'antd'

import type { Density } from '../constants/preferences'

export interface ThemeSettings {
  dark: boolean
  density: Density
  primaryColor: string
}

export const DEFAULT_THEME: ThemeSettings = {
  dark: false,
  density: 'standard',
  primaryColor: '#1677ff',
}

const FONT_FAMILY = [
  '-apple-system',
  'BlinkMacSystemFont',
  '"SF Pro Text"',
  '"PingFang SC"',
  '"Helvetica Neue"',
  'sans-serif',
].join(', ')

/** 密度对应 PRD 的紧凑 / 标准 / 宽松，统一控制字号、控件高度与留白。 */
export const DENSITY_TOKENS: Record<
  Density,
  { fontSize: number; controlHeight: number; padding: number; gap: number; radius: number }
> = {
  compact: { fontSize: 13, controlHeight: 30, padding: 10, gap: 8, radius: 8 },
  standard: { fontSize: 14, controlHeight: 34, padding: 14, gap: 12, radius: 10 },
  relaxed: { fontSize: 15, controlHeight: 40, padding: 18, gap: 16, radius: 12 },
}

/**
 * 根据当前明暗、密度与强调色生成 Ant Design 主题。
 *
 * @param settings 已解析的运行时主题设置（系统偏好需调用方先合成）
 */
export function themeConfigOf(settings: ThemeSettings): ThemeConfig {
  const dark = settings.dark
  const density = DENSITY_TOKENS[settings.density]

  return {
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: settings.primaryColor,
      colorInfo: settings.primaryColor,
      fontFamily: FONT_FAMILY,
      fontSize: density.fontSize,
      lineHeight: 1.6,
      controlHeight: density.controlHeight,
      borderRadius: density.radius,
      borderRadiusLG: density.radius + 4,
      wireframe: false,
      colorBgLayout: dark ? '#000000' : '#f5f5f7',
      colorBgContainer: dark ? '#1c1c1e' : '#ffffff',
      colorBgElevated: dark ? '#2c2c2e' : '#ffffff',
      colorText: dark ? '#f5f5f7' : '#1d1d1f',
      colorTextSecondary: dark ? '#a1a1a6' : '#6e6e73',
      colorBorderSecondary: dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
    },
    components: {
      Layout: {
        headerBg: 'transparent',
        bodyBg: 'transparent',
        siderBg: 'transparent',
        headerHeight: 60,
        headerPadding: '0 24px',
      },
      Menu: {
        itemHeight: density.controlHeight,
        itemBorderRadius: density.radius - 2,
        itemMarginInline: 6,
        itemMarginBlock: 1,
        itemSelectedBg: dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)',
        itemSelectedColor: dark ? '#f5f5f7' : '#1d1d1f',
        itemColor: dark ? 'rgba(235,235,245,0.72)' : 'rgba(29,29,31,0.72)',
        itemHoverBg: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
      },
      Table: {
        headerBg: 'transparent',
        headerSplitColor: 'transparent',
        borderColor: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
        cellPaddingBlock: density.padding,
      },
      Button: { primaryShadow: 'none', defaultShadow: 'none', fontWeight: 500 },
      Segmented: {
        trackBg: dark ? 'rgba(120,120,128,0.24)' : 'rgba(120,120,128,0.12)',
        itemSelectedBg: dark ? '#48484a' : '#ffffff',
      },
      Drawer: { colorBgElevated: dark ? '#1c1c1e' : '#ffffff' },
      Modal: { contentBg: dark ? '#1c1c1e' : '#ffffff' },
      Card: { colorBgContainer: dark ? '#1c1c1e' : '#ffffff' },
    },
  }
}
