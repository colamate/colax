/**
 * @name mobile-layout.test.ts
 * @description 自动化测试：Manager 移动端顶部 Tab 无滚动条与筛选控件等宽适配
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

describe('Alpha Admin 移动端适配规范', () => {
  it('移动端顶部一级/二级导航隐藏滚动条并均匀排布 Tab', () => {
    const css = read('App.module.css')
    expect(css).toContain('scrollbar-width: none')
    expect(css).toContain('.mobilePrimary::-webkit-scrollbar')
    expect(css).toContain('.mobileSubNav::-webkit-scrollbar')
    expect(css).toContain('overflow-y: hidden')
    expect(css).toContain('.mobileSubNav :global(.ant-menu-horizontal)')
    expect(css).toMatch(/\.mobileSubNav[^{]*\.ant-menu-submenu\)\s*\{[^}]*flex:\s*1 1 0/s)
    expect(css).toMatch(
      /\.mobilePrimary[^{]*\.ant-menu-horizontal\)\s*\{[^}]*justify-content:\s*space-evenly/s,
    )
    expect(read('App.tsx')).toContain('<Brand compact />')
  })

  it('移动端筛选控件统一全宽、等高，操作按钮铺满一行', () => {
    const css = read('widgets/module/page-frame/pageFrame.module.css')
    expect(css).toContain('@media (max-width: 767px)')
    expect(css).toContain('grid-template-columns: repeat(2, minmax(0, 1fr))')
    expect(css).toContain('.filters > :last-child:nth-child(odd)')
    expect(css).toContain('.filters > *')
    expect(css).toContain('width: 100% !important')
    expect(css).toContain('height: var(--ctrl-h) !important')
    expect(css).toContain('.actions > :global(.ant-btn)')
    expect(css).toMatch(/\.actions > :global\(\.ant-btn\)\s*\{[^}]*flex:\s*1 1 0/s)
  })

  it('会话日志筛选栏不再用内联固定宽度，改由响应式样式统一控制', () => {
    const tsx = read('pages/hola/sessions/SessionLogs.tsx')
    expect(tsx).not.toMatch(/style=\{\{\s*width:\s*\d+\s*\}\}/)
    expect(tsx).toContain('styles.logSearchInput')
    expect(tsx).toContain('styles.logSearchFieldSelect')
    expect(tsx).toContain('styles.logStatusSelect')
    expect(tsx).toContain('styles.logOperatorSelect')
    const css = read('pages/hola/hola.module.css')
    expect(css).toContain('.logSearchInput')
    expect(css).toContain('.logOperatorSelect')
  })
})
