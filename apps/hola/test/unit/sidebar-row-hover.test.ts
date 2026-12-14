/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

/**
 * 侧栏整行悬停回归：工作区行与账户行都是「主体 + 行尾图标按钮」的复合行，
 * 悬停时只能出现一块底色，不能出现与图标按钮分离的第二段 hover。
 *
 * 用例读取组件 CSS 而不是渲染，与 `ui-tokens.test.ts` 的约定一致；
 * 修复前 `.head` / `.account` 没有底色、图标按钮各自绘制 hover，必然失败。
 */
const HERE = dirname(fileURLToPath(import.meta.url))
const COMPONENTS = join(HERE, '../../src/pages/sessions/components')

const projectCss = readFileSync(join(COMPONENTS, 'ProjectGroup.module.css'), 'utf8')
const siderCss = readFileSync(join(COMPONENTS, 'LeftSider.module.css'), 'utf8')

describe('侧栏复合行悬停', () => {
  it('工作区行由行容器提供整块底色', () => {
    expect(projectCss).toMatch(
      /\.head:hover,\s*\.head:focus-within\s*\{[^}]*background:\s*var\(--c-hover\)/s,
    )
    // 主体按钮自己不再绘制底色，避免与行底色错位成两段。
    expect(projectCss).not.toMatch(/\.main:hover[^{]*\{[^}]*background:/s)
  })

  it('账户行由行容器提供整块底色', () => {
    expect(siderCss).toMatch(
      /\.account:hover,\s*\.account:focus-within\s*\{[^}]*background:\s*var\(--c-hover\)/s,
    )
    expect(siderCss).not.toMatch(/\.accountButton:hover\s*\{/)
  })

  it('行尾图标按钮只改颜色，不再叠加第二块底色', () => {
    expect(projectCss).toMatch(/\.head \.actionButton:hover[^{]*\{[^}]*background:\s*transparent/s)
    expect(siderCss).toMatch(
      /\.account \.settingsButton:hover[^{]*\{[^}]*background:\s*transparent/s,
    )
  })
})
