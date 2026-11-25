import { theme, type ThemeConfig } from 'antd'

export type ThemePreset = 'light' | 'dark' | 'compact' | 'dark-compact'

export interface ThemeSettings {
  preset: ThemePreset
  primaryColor: string
  borderRadius: number
}

const STORAGE_KEY = 'colax.manager.theme.v1'

export const DEFAULT_THEME: ThemeSettings = {
  preset: 'light',
  primaryColor: '#1677ff',
  borderRadius: 6,
}

export const PRESET_COLORS = [
  '#1677ff',
  '#722ed1',
  '#13c2c2',
  '#52c41a',
  '#fa8c16',
  '#eb2f96',
  '#f5222d',
]

const PRESETS: ThemePreset[] = ['light', 'dark', 'compact', 'dark-compact']

export const PRESET_LABELS: Record<ThemePreset, string> = {
  light: '明亮',
  dark: '暗色',
  compact: '紧凑',
  'dark-compact': '暗色紧凑',
}

export function loadTheme(): ThemeSettings {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw === null) {
    return DEFAULT_THEME
  }
  try {
    const parsed = JSON.parse(raw) as Partial<ThemeSettings>
    return {
      preset: PRESETS.includes(parsed.preset as ThemePreset)
        ? (parsed.preset as ThemePreset)
        : DEFAULT_THEME.preset,
      primaryColor: validColor(parsed.primaryColor)
        ? parsed.primaryColor!
        : DEFAULT_THEME.primaryColor,
      borderRadius:
        typeof parsed.borderRadius === 'number' &&
        parsed.borderRadius >= 0 &&
        parsed.borderRadius <= 16
          ? parsed.borderRadius
          : DEFAULT_THEME.borderRadius,
    }
  } catch {
    return DEFAULT_THEME
  }
}

export function saveTheme(settings: ThemeSettings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
}

function validColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
}

export function isDark(preset: ThemePreset): boolean {
  return preset === 'dark' || preset === 'dark-compact'
}

export function themeConfigOf(settings: ThemeSettings): ThemeConfig {
  const dark = isDark(settings.preset)
  const compact = settings.preset === 'compact' || settings.preset === 'dark-compact'
  let algorithm: ThemeConfig['algorithm'] = theme.defaultAlgorithm
  if (dark && compact) {
    algorithm = [theme.darkAlgorithm, theme.compactAlgorithm]
  } else if (dark) {
    algorithm = theme.darkAlgorithm
  } else if (compact) {
    algorithm = theme.compactAlgorithm
  }

  return {
    algorithm,
    token: {
      colorPrimary: settings.primaryColor,
      borderRadius: settings.borderRadius,
    },
    components: {
      Layout: {
        headerBg: 'transparent',
        headerHeight: 64,
        headerPadding: '0 24px',
        bodyBg: 'transparent',
        siderBg: 'transparent',
      },
      Menu: {
        itemBorderRadius: settings.borderRadius,
      },
      Table: {
        headerBg: 'transparent',
      },
    },
  }
}
