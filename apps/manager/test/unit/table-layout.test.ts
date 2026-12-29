/**
 * @name table-layout.test.ts
 * @description 自动化测试：一屏式数据表格布局（固定搜索/表头/分页、仅表格正文滚动）
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '../..')
const SRC = join(ROOT, 'src')

function read(relative: string): string {
  return readFileSync(join(SRC, relative), 'utf8')
}

const TABLE_PAGES = [
  'pages/users/users.tsx',
  'pages/audit/audit.tsx',
  'pages/hola/sessions/SessionLogs.tsx',
  'pages/hola/operators/OperatorsPanel.tsx',
  'pages/permissions/components/ManagersPanel.tsx',
  'pages/permissions/components/RolesPanel.tsx',
]

describe('Alpha Admin 数据表格一屏布局规范', () => {
  it('所有列表页启用页面填满一屏、表格正文独立滚动', () => {
    for (const file of TABLE_PAGES) {
      const source = read(file)
      expect(source, file).toContain('data-table-page')
      expect(source, file).toContain('fill')
      expect(source, file).toMatch(/scroll=\{\{ x: (?:compact \? \d+ : )?\d+, y: 1 \}\}/)
    }
    const appCss = read('App.module.css')
    expect(appCss).toContain('.main:has([data-table-page])')
    expect(appCss).toContain('overflow: hidden')
    expect(appCss).toContain('.mobileBody:has([data-table-page])')
  })

  it('SectionCard 支持 fill 模式并把高度链路传递到 Antd Table', () => {
    const frame = read('widgets/module/page-frame/pageFrame.tsx')
    expect(frame).toContain('fill?: boolean')
    expect(frame).toContain('PANEL_BODY_FILL_STYLE')
    expect(frame).toContain('styles.panelFill')
    expect(frame).toContain('styles.panelBodyFill')
    const css = read('widgets/module/page-frame/pageFrame.module.css')
    expect(css).toContain('.panelFill')
    expect(css).toContain('.panelBodyFill :global(.ant-table-wrapper)')
    expect(css).toContain('.panelBodyFill :global(.ant-spin)')
    expect(css).toContain('.panelBodyFill :global(.ant-spin-container)')
    expect(css).toContain('.panelBodyFill :global(.ant-table-header)')
    expect(css).toContain('max-height: none !important')
    expect(css).toContain('overflow-y: auto !important')
    expect(css).toContain('.ant-table-pagination.ant-pagination')
  })

  it('桌面端工具栏单行不换行、控件等高，分页按钮独立尺寸与间距', () => {
    const css = read('widgets/module/page-frame/pageFrame.module.css')
    expect(css).toContain('flex-wrap: nowrap')
    expect(css).toMatch(/\.filters\s*\{[^}]*flex: 1 1 auto/s)
    expect(css).toMatch(/\.actions\s*\{[^}]*flex-shrink: 0/s)
    expect(css).toContain('height: var(--ctrl-h) !important')
    expect(css).toContain('gap: var(--sp-1-5)')
    expect(css).toContain('width: var(--ctrl-h-sm)')
    expect(css).toContain('min-width: var(--ctrl-h-sm)')
    expect(css).toMatch(
      /@media \(max-width: 767px\)[\s\S]*\.ant-pagination-total-text[\s\S]*display: none/s,
    )
    const appCss = read('App.module.css')
    expect(appCss).toContain('font-size: var(--fs-xl)')
    expect(appCss).toMatch(
      /@media \(max-width: 767px\)[\s\S]*\.pageSubtitle\s*\{[^}]*display: none/s,
    )
    expect(appCss).toContain('font-size: var(--fs-title)')
  })

  it('权限管理直接按侧栏分区渲染面板，不再出现重复页签', () => {
    const tsx = read('pages/permissions/permissions.tsx')
    expect(tsx).not.toContain('Tabs')
    expect(tsx).toContain("props.tab === 'managers'")
    expect(tsx).toContain("props.tab === 'audit'")
    expect(tsx).toContain('<RolesPanel')
    const app = read('App.tsx')
    expect(app).toContain('PERMISSIONS_TABS')
    expect(app).toContain('mobileSubNav')
    expect(app).toContain('permissionsHref')
    expect(app).not.toContain('onTabChange')
  })
})
