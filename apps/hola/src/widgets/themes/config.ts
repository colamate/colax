import { theme, type ThemeConfig } from 'antd'

export interface ThemeSettings {
  dark: boolean
  primaryColor: string
}

export const DEFAULT_THEME: ThemeSettings = {
  dark: false,
  primaryColor: '#1677ff',
}

export function themeConfigOf(settings: ThemeSettings): ThemeConfig {
  return {
    algorithm: settings.dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: settings.primaryColor,
      borderRadius: 6,
    },
    components: {
      Layout: {
        headerBg: 'transparent',
        headerHeight: 64,
        headerPadding: '0 24px',
        bodyBg: 'transparent',
      },
    },
  }
}
