/**
 * @name apple-style.test.ts
 * @description 自动化测试：Alpha Admin 苹果风表格、标题与控件规范守卫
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
const SRC = join(HERE, '../../src')

function read(relative: string): string {
  return readFileSync(join(SRC, relative), 'utf8')
}

describe('Alpha Admin 苹果风样式规范', () => {
  it('圆角与字号阶梯使用 Apple 风格令牌', () => {
    const tokens = read('common/styles/tokens.css')
    expect(tokens).toMatch(/--r-xs:\s*4px/)
    expect(tokens).toMatch(/--r-sm:\s*8px/)
    expect(tokens).toMatch(/--r-md:\s*12px/)
    expect(tokens).toMatch(/--r-lg:\s*16px/)
    expect(tokens).toMatch(/--r-xl:\s*20px/)
    expect(tokens).toMatch(/--r-panel:\s*28px/)
    expect(tokens).toMatch(/--fs-xs:\s*11px/)
    expect(tokens).toMatch(/--fs-sm:\s*12px/)
    expect(tokens).toMatch(/--fs-base:\s*13px/)
    expect(read('common/styles/base.css')).toContain('line-height: var(--lh-body)')
  })

  it('页面主标题、副标题、卡片标题与弹层标题层级统一', () => {
    const app = read('App.module.css')
    expect(app).toMatch(
      /\.pageTitle\s*\{[^}]*font-size:\s*var\(--fs-2xl\)[^}]*font-weight:\s*600[^}]*line-height:\s*var\(--lh-tight\)/s,
    )
    expect(app).toMatch(
      /\.pageSubtitle\s*\{[^}]*font-size:\s*var\(--fs-base\)[^}]*color:\s*var\(--c-fg-2\)/s,
    )
    expect(read('widgets/ui/card.module.css')).toMatch(
      /\.title\s*\{[^}]*font-size:\s*var\(--fs-lg\)[^}]*font-weight:\s*600/s,
    )
    expect(read('widgets/ui/dialog.module.css')).toMatch(
      /\.title\s*\{[^}]*font-size:\s*var\(--fs-title\)[^}]*line-height:\s*var\(--lh-none\)/s,
    )
    expect(read('widgets/ui/overlay.module.css')).toMatch(
      /\.popup\s*\{[^}]*border-radius:\s*var\(--r-panel\)/s,
    )
  })

  it('表格按苹果风规范：仅横向分隔线、统一行高、列对齐与右对齐操作列', () => {
    const tableCss = read('widgets/ui/table.module.css')
    expect(tableCss).toMatch(/\.wrapper\s*\{[^}]*border-top:\s*1px solid var\(--c-border\)/s)
    expect(tableCss).toMatch(/\.row\s*\{[^}]*height:\s*var\(--row-h\)/s)
    expect(tableCss).toMatch(
      /\.head\s*\{[^}]*font-size:\s*var\(--fs-sm\)[^}]*font-weight:\s*600[^}]*color:\s*var\(--c-fg-2\)/s,
    )
    expect(tableCss).toMatch(/\.cell\s*\{[^}]*padding:\s*var\(--sp-3\)/s)
    expect(tableCss).toContain('.alignRight')
    expect(tableCss).toContain('.numeric')
    expect(tableCss).not.toContain('nth-child')
    expect(tableCss).not.toContain('border-left')
    expect(tableCss).not.toContain('border-right')

    for (const [file, marker] of [
      ['pages/users/users.tsx', '加入黑名单'],
      ['pages/hola/sessions/SessionLogs.tsx', 'session-log-preview'],
      ['pages/hola/operators/OperatorsPanel.tsx', 'operator-row'],
      ['pages/permissions/components/ManagersPanel.tsx', '新建管理员'],
      ['pages/permissions/components/RolesPanel.tsx', '新建角色'],
    ] as const) {
      const source = read(file)
      expect(source).toContain(marker)
      expect(source, `${file} 操作列必须右对齐`).toContain(
        '<TableHead align="right">操作</TableHead>',
      )
    }
  })

  it('表单控件、卡片与登录页符合扁平描边规范', () => {
    for (const file of [
      'widgets/ui/input.module.css',
      'widgets/ui/select.module.css',
      'widgets/ui/textarea.module.css',
    ]) {
      expect(read(file), `${file} 应使用画布底色`).toContain('background: var(--c-bg)')
    }
    expect(read('pages/login/login.module.css')).not.toContain('box-shadow')
    expect(read('widgets/ui/card.module.css')).not.toContain('box-shadow')
    expect(read('widgets/ui/alert.module.css')).toContain('border-color: var(--c-danger)')
  })

  it('内容区统一最大宽度并保持 OpenCode Console 紧凑信息密度', () => {
    const app = read('App.module.css')
    expect(app).toMatch(/\.content\s*\{[^}]*max-width:\s*1280px/s)
    expect(app).toMatch(/\.content\s*\{[^}]*margin:\s*0 auto/s)
    expect(read('widgets/ui/table.module.css')).toMatch(
      /\.table\s*\{[^}]*font-variant-numeric:\s*tabular-nums/s,
    )
    expect(read('widgets/ui/table.module.css')).toMatch(
      /\.cell\s*\{[^}]*line-height:\s*var\(--lh-normal\)/s,
    )
  })

  it('数据页使用统一内容留白与主次文案层级', () => {
    for (const file of [
      'pages/hola/hola.module.css',
      'pages/users/users.module.css',
      'pages/audit/audit.module.css',
      'pages/permissions/permissions.module.css',
    ]) {
      expect(read(file), `${file} 页面留白`).toContain('padding: var(--sp-6)')
    }
    expect(read('pages/profile/profile.module.css')).toMatch(
      /\.label\s*\{[^}]*font-size:\s*var\(--fs-sm\)[^}]*font-weight:\s*500/s,
    )
    expect(read('pages/profile/profile.module.css')).toMatch(
      /\.value\s*\{[^}]*font-size:\s*var\(--fs-base\)/s,
    )
  })
})
