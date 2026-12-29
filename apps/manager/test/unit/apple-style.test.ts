/**
 * @name apple-style.test.ts
 * @description 自动化测试：Alpha Admin 已迁移 Ant Design v6 且保留统一主题规范
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { buildAntdTheme } from '@common/config/antd-theme'
import { HOLA_MENU, PRIMARY_NAV } from '@common/config/navigation'
import { PERMISSIONS_TABS } from '@common/config/routes'
import {
  HOLA_GROUP_ICONS,
  HOLA_LEAF_ICONS,
  PRIMARY_NAV_ICONS,
  PERMISSIONS_ICONS,
} from '@widget/module/nav-icons/navIcons'
import { DEFAULT_THEME } from '@common/config/themes'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '../..')
const SRC = join(ROOT, 'src')

function read(relative: string): string {
  return readFileSync(join(SRC, relative), 'utf8')
}

function collectTsx(root: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const full = join(root, entry.name)
    if (entry.isDirectory()) files.push(...collectTsx(full))
    else if (entry.name.endsWith('.tsx')) files.push(full)
  }
  return files
}

describe('Alpha Admin Ant Design 迁移规范', () => {
  it('依赖使用 antd v6 与 @ant-design/icons，并移除旧 UI 运行时', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>
      devDependencies: Record<string, string>
    }
    expect(pkg.dependencies.react).toMatch(/^\^?19\./)
    expect(pkg.dependencies['react-dom']).toMatch(/^\^?19\./)
    expect(pkg.devDependencies['@types/react']).toMatch(/^\^?19\./)
    expect(pkg.devDependencies['@types/react-dom']).toMatch(/^\^?19\./)
    expect(pkg.dependencies.antd).toMatch(/^\^?6\./)
    expect(pkg.dependencies['@ant-design/icons']).toMatch(/^\^?6\./)
    expect(pkg.dependencies['@base-ui/react']).toBeUndefined()
    expect(pkg.dependencies['lucide-react']).toBeUndefined()
    expect(pkg.dependencies.sonner).toBeUndefined()
    expect(existsSync(join(SRC, 'widgets/ui'))).toBe(false)
  })

  it('所有页面不再引用旧 UI 组件库，统一从 antd 导入', () => {
    const offenders: string[] = []
    let antdFiles = 0
    for (const file of collectTsx(SRC)) {
      const source = readFileSync(file, 'utf8')
      if (/@widget\/ui|@base-ui\/react|lucide-react|from 'sonner'/.test(source)) {
        offenders.push(file)
      }
      if (source.includes("from 'antd'")) antdFiles += 1
    }
    expect(offenders).toEqual([])
    expect(antdFiles).toBeGreaterThanOrEqual(10)
  })

  it('入口使用 ConfigProvider + AntdApp，并按主题偏好生成 Ant Design 令牌', () => {
    const app = read('App.tsx')
    expect(app).toContain('ConfigProvider')
    expect(app).toContain('AntdApp.useApp()')
    expect(app).toContain('buildAntdTheme')
    expect(app).toContain('Layout')
    expect(app).toContain('Menu')
    expect(app).toContain('zhCN')

    const theme = read('common/config/antd-theme.ts')
    expect(theme).toContain('settings.token.colorPrimary')
    expect(theme).toContain('settings.token.colorInfo')
    expect(theme).toContain('settings.token.fontSize')
    expect(theme).toContain('settings.token.sizeStep')
    expect(theme).toContain('settings.token.sizeUnit')
    expect(theme).toContain('settings.token.borderRadius')
    expect(theme).toContain('settings.token.wireframe')
  })

  it('页面使用 Ant Design 表格、分页、弹窗与表单', () => {
    for (const file of [
      'pages/audit/audit.tsx',
      'pages/users/users.tsx',
      'pages/hola/sessions/SessionLogs.tsx',
      'pages/hola/operators/OperatorsPanel.tsx',
      'pages/permissions/components/ManagersPanel.tsx',
      'pages/permissions/components/RolesPanel.tsx',
    ]) {
      const source = read(file)
      expect(source, file).toContain('Table')
      expect(source, file).toContain('pagination=')
      expect(source, file).toContain("from 'antd'")
    }
    expect(read('pages/permissions/components/RoleFormDialog.tsx')).toContain('<Modal')
    expect(read('pages/permissions/components/RoleFormDialog.tsx')).toContain('<Form')
    expect(read('pages/login/login.tsx')).toContain('<Form')
  })

  it('壳层与内容容器保留统一间距、最大宽度与基础令牌', () => {
    const app = read('App.module.css')
    expect(app).toMatch(/\.content\s*\{[^}]*max-width:\s*1280px/s)
    expect(app).toMatch(/\.main\s*\{[^}]*padding:/s)
    expect(read('common/styles/base.css')).not.toContain('button:active')
    expect(read('common/styles/tokens.css')).toContain('--r-panel')
  })

  it('顶栏与侧栏固定，只有内容区滚动，避免页面上下波动', () => {
    const app = read('App.module.css')
    const sidebar = read('widgets/module/sidebar/managerSidebar.module.css')
    expect(app).toMatch(/\.shell\s*\{[^}]*height:\s*100dvh/s)
    expect(app).toMatch(/\.shell\s*\{[^}]*overflow:\s*hidden/s)
    expect(app).not.toMatch(/\.shell\s*\{[^}]*flex-direction:\s*column/s)
    expect(app).toMatch(/\.right\s*\{[^}]*flex-direction:\s*column/s)
    expect(app).not.toMatch(/\.topbar\s*\{[^}]*position:\s*sticky/s)
    expect(app).toMatch(/\.topbar\s*\{[^}]*flex-shrink:\s*0/s)
    expect(app).toMatch(/\.right\s*\{[^}]*min-height:\s*0[^}]*overflow:\s*hidden/s)
    expect(app).toMatch(/\.main\s*\{[^}]*min-height:\s*0[^}]*overflow-y:\s*auto/s)
    expect(app).toMatch(/\.main\s*\{[^}]*overscroll-behavior:\s*contain/s)
    expect(app).toMatch(
      /\.mobileBody\s*\{[^}]*min-height:\s*0[^}]*flex:\s*1[^}]*overflow-y:\s*auto/s,
    )
    expect(sidebar).not.toMatch(/\.sider\s*\{[^}]*position:\s*sticky/s)
    expect(sidebar).toMatch(/\.sider\s*\{[^}]*height:\s*100%/s)
    expect(sidebar).toMatch(/\.nav\s*\{[^}]*overflow-y:\s*auto/s)
  })

  it('主题编辑器默认值与 Ant Design seed token 映射准确，其余组件保留默认样式', () => {
    expect(DEFAULT_THEME).toEqual({
      token: {
        colorPrimary: '#0c45ff',
        colorInfo: '#0c45ff',
        fontSize: 13,
        sizeStep: 4,
        sizeUnit: 2,
        borderRadius: 4,
        wireframe: false,
      },
    })
    const theme = buildAntdTheme(DEFAULT_THEME)
    expect(theme.token).toEqual({
      ...DEFAULT_THEME.token,
      colorTextSecondary: '#5f5f64',
      colorTextTertiary: '#6e6e73',
      colorSuccess: '#117a45',
      colorError: '#d70015',
      colorWarning: '#945600',
      fontSizeSM: 12,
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
      motionEaseOut: 'cubic-bezier(0.23, 1, 0.32, 1)',
      motionEaseInOut: 'cubic-bezier(0.77, 0, 0.175, 1)',
      motionDurationFast: '120ms',
      motionDurationMid: '180ms',
      motionDurationSlow: '240ms',
      motion: true,
    })
    expect(theme.algorithm).toBeUndefined()
    expect(theme.components).toEqual({
      Button: { iconGap: 2 },
      Menu: { horizontalLineHeight: 'var(--topbar-h)', iconMarginInlineEnd: 4 },
      Table: {
        cellPaddingInline: 12,
        cellPaddingBlock: 12,
        cellPaddingInlineMD: 12,
        cellPaddingBlockMD: 12,
      },
    })
    expect(read('common/styles/tokens.css')).not.toContain('data-manager-')
    expect(read('common/config/themes.ts')).toContain('colax.manager.theme.v3')
  })

  it('一级、二级与三级菜单均配置图标', () => {
    for (const item of PRIMARY_NAV) expect(PRIMARY_NAV_ICONS[item.key]).toBeDefined()
    for (const group of HOLA_MENU) {
      expect(HOLA_GROUP_ICONS[group.key]).toBeDefined()
      for (const leaf of group.children) expect(HOLA_LEAF_ICONS[leaf.key]).toBeDefined()
    }
    for (const tab of PERMISSIONS_TABS) expect(PERMISSIONS_ICONS[tab.value]).toBeDefined()
  })
})
