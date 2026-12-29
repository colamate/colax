/**
 * @name accessibility-design.test.ts
 * @description 自动化测试：Manager 对比度、语义结构、可访问名称与移动端固定操作列
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { buildAntdTheme } from '@common/config/antd-theme'
import { DEFAULT_THEME } from '@common/config/themes'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '../..')
const SRC = join(ROOT, 'src')

function read(relative: string): string {
  return readFileSync(join(SRC, relative), 'utf8')
}

function luminance(hex: string): number {
  const value = hex.replace('#', '')
  const channels = [0, 2, 4].map(
    (index) => Number.parseInt(value.slice(index, index + 2), 16) / 255,
  )
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground)
  const b = luminance(background)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

describe('Alpha Admin 可访问性与移动端操作列规范', () => {
  it('语义色与辅助文字对白底/画布对比度 >= 4.5:1', () => {
    const tokens = read('common/styles/tokens.css')
    const value = (name: string): string => {
      const match = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(tokens)
      expect(match, `${name} 应使用可直接校验的十六进制色值`).not.toBeNull()
      return match![1]!
    }
    for (const name of [
      '--c-fg',
      '--c-fg-2',
      '--c-fg-3',
      '--c-danger',
      '--c-success',
      '--c-warn',
      '--c-accent',
    ]) {
      expect(contrast(value(name), '#ffffff'), `${name} 对白底`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(value(name), '#f5f5f7'), `${name} 对画布`).toBeGreaterThanOrEqual(4.5)
    }
    const theme = buildAntdTheme(DEFAULT_THEME)
    expect(theme.token?.colorTextSecondary).toBe('#5f5f64')
    expect(theme.token?.colorTextTertiary).toBe('#6e6e73')
    expect(theme.token?.colorSuccess).toBe('#117a45')
    expect(theme.token?.colorError).toBe('#d70015')
    expect(theme.token?.colorWarning).toBe('#945600')
    expect(theme.token?.fontSizeSM).toBe(12)
  })

  it('页面标题层级连续：h1 页面标题 + h2 分区标题，设置面板使用 h3', () => {
    const frame = read('widgets/module/page-frame/pageFrame.tsx')
    expect(frame).toContain('level={2}')
    expect(frame).not.toContain('level={5}')
    const settings = read('widgets/module/settingsPanel/settingsPanel.tsx')
    expect(settings).toContain('level={3}')
    expect(settings).not.toContain('level={5}')
  })

  it('路由同步 document.title，提供跳到主内容链接与主内容焦点目标', () => {
    const app = read('App.tsx')
    expect(app).toContain('document.title')
    expect(app).toContain('Alpha Admin')
    expect(app).toContain('href="#manager-main-content"')
    expect(app).toContain('id="manager-main-content"')
    expect(app).toContain('tabIndex={-1}')
    expect(read('App.module.css')).toContain('.skipLink:focus-visible')
  })

  it('全部列表搜索/筛选控件具备可访问名称，行操作列在移动端固定在右侧', () => {
    const pages = [
      'pages/users/users.tsx',
      'pages/audit/audit.tsx',
      'pages/hola/sessions/SessionLogs.tsx',
      'pages/hola/operators/OperatorsPanel.tsx',
      'pages/permissions/components/ManagersPanel.tsx',
      'pages/permissions/components/RolesPanel.tsx',
    ]
    for (const file of pages) {
      expect(read(file), file).toContain('aria-label=')
    }
    for (const file of pages.filter((file) => file !== 'pages/audit/audit.tsx')) {
      expect(read(file), `${file} 引用了 useIsMobile`).toContain('useIsMobile')
    }
    for (const file of [
      'pages/users/users.tsx',
      'pages/hola/sessions/SessionLogs.tsx',
      'pages/hola/operators/OperatorsPanel.tsx',
      'pages/permissions/components/ManagersPanel.tsx',
      'pages/permissions/components/RolesPanel.tsx',
    ]) {
      expect(read(file), file).toContain("fixed: 'right'")
    }
    const frameCss = read('widgets/module/page-frame/pageFrame.module.css')
    expect(frameCss).toContain('.ant-table-tbody .ant-btn')
    expect(frameCss).toContain('height: var(--ctrl-h) !important')
  })
})
