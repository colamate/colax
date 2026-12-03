import { theme, type ThemeConfig } from 'antd'

export interface ThemeSettings {
  dark: boolean
  primaryColor: string
}

export const DEFAULT_THEME: ThemeSettings = {
  dark: false,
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

export function themeConfigOf(settings: ThemeSettings): ThemeConfig {
  const dark = settings.dark

  return {
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: settings.primaryColor,
      colorInfo: settings.primaryColor,
      fontFamily: FONT_FAMILY,
      fontSize: 14,
      lineHeight: 1.6,
      controlHeight: 34,
      borderRadius: 10,
      borderRadiusLG: 14,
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
        itemHeight: 38,
        itemBorderRadius: 8,
        itemMarginInline: 8,
        itemMarginBlock: 2,
        itemSelectedBg: dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)',
        itemSelectedColor: dark ? '#f5f5f7' : '#1d1d1f',
        itemColor: dark ? 'rgba(235,235,245,0.72)' : 'rgba(29,29,31,0.72)',
        itemHoverBg: dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
      },
      Table: {
        headerBg: 'transparent',
        headerSplitColor: 'transparent',
        borderColor: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
        cellPaddingBlock: 12,
      },
      Button: { primaryShadow: 'none', defaultShadow: 'none', fontWeight: 500 },
      Segmented: {
        trackBg: dark ? 'rgba(120,120,128,0.24)' : 'rgba(120,120,128,0.12)',
        itemSelectedBg: dark ? '#48484a' : '#ffffff',
      },
      Drawer: { colorBgElevated: dark ? '#1c1c1e' : '#f5f5f7' },
    },
  }
}
