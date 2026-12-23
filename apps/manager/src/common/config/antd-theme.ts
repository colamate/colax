/**
 * @name antd-theme.ts
 * @description 将 Alpha Admin 主题偏好映射为 Ant Design v6 ConfigProvider 主题令牌。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { theme as antdTheme, type ThemeConfig } from 'antd'

import type { ThemeSettings } from '@common/config/themes'

/**
 * 根据明暗、字号、密度与强调色生成 Ant Design 主题配置。
 *
 * @param settings 管理端主题偏好
 * @param dark 是否处于暗色模式
 * @returns ConfigProvider theme 配置
 */
export function buildAntdTheme(settings: ThemeSettings, dark: boolean): ThemeConfig {
  const fontSize = settings.fontScale === 'small' ? 12 : settings.fontScale === 'large' ? 15 : 13
  const controlHeight =
    settings.density === 'compact' ? 28 : settings.density === 'relaxed' ? 40 : 32
  const unit = settings.density === 'compact' ? 3 : settings.density === 'relaxed' ? 5 : 4
  return {
    algorithm: dark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: {
      colorPrimary: settings.primaryColor,
      colorInfo: settings.primaryColor,
      colorLink: settings.primaryColor,
      borderRadius: 6,
      borderRadiusLG: 8,
      borderRadiusSM: 4,
      fontFamily:
        "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Helvetica Neue', Helvetica, Arial, sans-serif",
      fontFamilyCode: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace",
      fontSize,
      fontSizeSM: Math.max(10, fontSize - 1),
      fontSizeLG: fontSize + 3,
      fontSizeHeading3: 20,
      fontSizeHeading4: 16,
      controlHeight,
      controlHeightSM: Math.max(24, controlHeight - 4),
      controlHeightLG: controlHeight + 8,
      padding: unit * 4,
      paddingSM: unit * 3,
      paddingLG: unit * 6,
      margin: unit * 4,
      marginSM: unit * 3,
      marginLG: unit * 6,
    },
    components: {
      Layout: {
        headerHeight: 56,
        headerPadding: '0 24px',
      },
      Menu: {
        itemHeight: 34,
        itemBorderRadius: 8,
        subMenuItemBg: 'transparent',
      },
      Table: {
        headerBg: 'transparent',
        headerSplitColor: 'transparent',
        cellPaddingBlock: 12,
        cellPaddingInline: 12,
      },
      Modal: {
        contentBg: dark ? '#1c1c1e' : '#ffffff',
        headerBg: dark ? '#1c1c1e' : '#ffffff',
      },
    },
  }
}
