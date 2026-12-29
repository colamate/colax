/**
 * @name antd-theme.ts
 * @description 将主题编辑器配置映射为 Ant Design ConfigProvider 主题令牌。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ThemeConfig } from 'antd'

import type { ThemeSettings } from '@common/config/themes'

/**
 * 生成 Ant Design 主题配置：透传主题编辑器 seed token，并追加统一的动效与降级令牌。
 *
 * @param settings 主题编辑器配置
 * @param options.reducedMotion 是否处于 `prefers-reduced-motion: reduce`
 * @returns ConfigProvider theme 配置
 */
export function buildAntdTheme(
  settings: ThemeSettings,
  options: { reducedMotion?: boolean } = {},
): ThemeConfig {
  const reducedMotion = options.reducedMotion === true
  return {
    token: {
      colorPrimary: settings.token.colorPrimary,
      colorInfo: settings.token.colorInfo,
      fontSize: settings.token.fontSize,
      sizeStep: settings.token.sizeStep,
      sizeUnit: settings.token.sizeUnit,
      borderRadius: settings.token.borderRadius,
      wireframe: settings.token.wireframe,
      // 对比度兜底：辅助文字与语义色对白底 >= 4.5:1，Tag 使用 12px 字号。
      colorTextSecondary: '#5f5f64',
      colorTextTertiary: '#6e6e73',
      colorSuccess: '#117a45',
      colorError: '#d70015',
      colorWarning: '#945600',
      fontSizeSM: 12,
      // 与 tokens.css 同源的表面、边框、文字与字体，覆盖 Popover/Tooltip/Dropdown 等默认视觉。
      colorBgLayout: '#f5f5f7',
      colorBgContainer: '#ffffff',
      colorBgElevated: '#ffffff',
      colorBgSpotlight: '#1d1d1f',
      colorBorder: 'rgba(0, 0, 0, 0.08)',
      colorBorderSecondary: 'rgba(0, 0, 0, 0.08)',
      colorSplit: 'rgba(0, 0, 0, 0.08)',
      colorText: '#1d1d1f',
      colorTextHeading: '#1d1d1f',
      colorIcon: '#6e6e73',
      colorIconHover: '#1d1d1f',
      colorFillAlter: '#fbfbfd',
      colorFillSecondary: 'rgba(0, 0, 0, 0.04)',
      colorFillTertiary: 'rgba(0, 0, 0, 0.04)',
      colorFillQuaternary: 'rgba(0, 0, 0, 0.02)',
      fontFamily:
        "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'PingFang SC', 'Helvetica Neue', 'Microsoft YaHei', sans-serif",
      boxShadowSecondary: '0 16px 48px rgba(0, 0, 0, 0.14)',
      // 与 CSS 令牌同源：入场/缩放用强 ease-out，面板移动用强 ease-in-out。
      motionEaseOut: 'cubic-bezier(0.23, 1, 0.32, 1)',
      motionEaseInOut: 'cubic-bezier(0.77, 0, 0.175, 1)',
      motionDurationFast: '120ms',
      motionDurationMid: '180ms',
      motionDurationSlow: '240ms',
      motion: !reducedMotion,
    },
    components: {
      // 按钮图标 2px、导航图标 4px；表格保留舒适内边距，避免主题 sizeUnit=2 时内容贴边。
      Button: {
        iconGap: 2,
      },
      Menu: {
        horizontalLineHeight: 'var(--topbar-h)',
        iconMarginInlineEnd: 4,
      },
      Table: {
        cellPaddingInline: 12,
        cellPaddingBlock: 12,
        cellPaddingInlineMD: 12,
        cellPaddingBlockMD: 12,
      },
    },
  }
}
