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
    expect(theme).toContain('antdTheme.darkAlgorithm')
    expect(theme).toContain('antdTheme.defaultAlgorithm')
    expect(theme).toContain('colorPrimary: settings.primaryColor')
    expect(theme).toContain('fontSize')
    expect(theme).toContain('controlHeight')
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
    expect(app).toMatch(/\.shell\s*\{[^}]*flex-direction:\s*column/s)
    expect(app).not.toMatch(/\.topbar\s*\{[^}]*position:\s*sticky/s)
    expect(app).toMatch(/\.topbar\s*\{[^}]*flex-shrink:\s*0/s)
    expect(app).toMatch(/\.body\s*\{[^}]*min-height:\s*0[^}]*overflow:\s*hidden/s)
    expect(app).toMatch(/\.main\s*\{[^}]*min-height:\s*0[^}]*overflow-y:\s*auto/s)
    expect(app).toMatch(/\.main\s*\{[^}]*overscroll-behavior:\s*contain/s)
    expect(app).toMatch(
      /\.mobileBody\s*\{[^}]*min-height:\s*0[^}]*flex:\s*1[^}]*overflow-y:\s*auto/s,
    )
    expect(sidebar).not.toMatch(/\.sider\s*\{[^}]*position:\s*sticky/s)
    expect(sidebar).toMatch(/\.sider\s*\{[^}]*height:\s*100%/s)
    expect(sidebar).toMatch(/\.nav\s*\{[^}]*overflow-y:\s*auto/s)
  })
})
